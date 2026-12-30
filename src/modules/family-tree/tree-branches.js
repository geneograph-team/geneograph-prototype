const TREE_BRANCH_PRESETS = [2, 4, 8, 16];

function treeBranchPaths(preset)
{
    const origins = ['F', 'M'];
    const levels = [[1, 2]];
    const depth = Math.log2(preset);
    let paths = ['F', 'M'];
    for (let level = 1; level < depth; level++)
    {
        levels.push(paths.flatMap((path, index) =>
        {
            const main = levels[level - 1][index];
            // Keep the accepted 2/4/8 numbering. At 16, pair each new
            // maternal origin with its existing main slot (1 -> 9, etc.).
            const companion = level === 3 ? main + 8 : origins.length + 1;
            origins[companion - 1] = path + 'M';
            return [main, companion];
        }));
        paths = paths.flatMap(path => [path + 'F', path + 'M']);
    }
    return { origins, levels };
}

// The parents every card stands under, by person. A person with several cards
// counts with the main one.
function treeShownParentalFamilies(scene)
{
    const shown = new Map();
    for (const family of scene?.colorFamilies || [])
        for (const id of family.children)
        {
            const card = scene.byOccurrence.get(id);
            const person = card?.canonicalPersonId || id;
            if (card && (card.primary !== false || !shown.has(person))) shown.set(person, family.canonicalId);
        }
    return shown;
}

// Colors follow the parents the tree shows, whatever kind of parents they are:
// those in `shown`, or the ones the tree would choose for a person out of view.
function treeBranchGraph(people, families, { shown = new Map(), ...preferences } = {})
{
    const ids = new Set(people.map(person => person.id));
    const candidates = new Map(), children = new Map(), childrenByFamily = new Map(), partners = new Map();
    const parentalFamilies = new Map();
    let unsupported = 0, conflicts = 0;
    for (const family of families)
    {
        const parents = [familyPartnerAId(family), familyPartnerBId(family)].filter(id => ids.has(id));
        if (parents.length === 2 && parents[0] !== parents[1])
        {
            for (const [person, partner] of [[parents[0], parents[1]], [parents[1], parents[0]]])
            {
                if (!partners.has(person)) partners.set(person, new Set());
                partners.get(person).add(partner);
            }
        }
        for (const child of family.childIds || [])
        {
            if (!ids.has(child)) continue;
            if (!childrenByFamily.has(family.id)) childrenByFamily.set(family.id, new Set());
            childrenByFamily.get(family.id).add(child);
            if (!parentalFamilies.has(child)) parentalFamilies.set(child, []);
            parentalFamilies.get(child).push(family);
            for (const parent of parents)
            {
                const role = familyPartnerRole(family, parent, { explicitOnly: true });
                if (!role || child === parent)
                {
                    unsupported++;
                    continue;
                }
                if (!candidates.has(child)) candidates.set(child, [new Map(), new Map()]);
                const side = candidates.get(child)[role === 'father' ? 0 : 1];
                if (!side.has(parent)) side.set(parent, { families: new Set(), isBiological: false });
                side.get(parent).families.add(family.id);
                if (parentChildRelationshipType(family, parent, child) === 'Biological') side.get(parent).isBiological = true;
            }
        }
    }
    const parents = new Map();
    for (const [child, sides] of candidates)
    {
        const recorded = parentalFamilies.get(child);
        const main = recorded.length < 2 ? recorded[0] : recorded.find(family => family.id === shown.get(child))
            || selectTreeParentalFamily(recorded, child, preferences, null,
                treeParentalFamilyCandidates(recorded, child, family => [familyPartnerAId(family), familyPartnerBId(family)]));
        parents.set(child, sides.map(side =>
        {
            const own = [...side].filter(([, { families }]) => families.has(main.id));
            // Without a father or mother there, a biological one of another family counts.
            const found = own.length ? own : [...side].filter(([, { isBiological }]) => isBiological);
            if (found.length !== 1)
            {
                if (found.length > 1) conflicts++;
                return null;
            }
            const [parent, { families }] = found[0];
            if (!children.has(parent)) children.set(parent, new Set());
            children.get(parent).add(child);
            return { parent, families };
        }));
    }
    const key = JSON.stringify([[...ids], [...parents].map(([child, sides]) => [child, sides.map(edge =>
        edge && [edge.parent, [...edge.families]])]), [...childrenByFamily].map(([id, members]) => [id, [...members]]),
        [...partners].map(([person, members]) => [person, [...members]]), unsupported, conflicts]);
    const withSeveralFamilies = new Set([...parentalFamilies].filter(([, list]) => list.length > 1).map(([id]) => id));
    return { ids, parents, children, childrenByFamily, partners, key, unsupported, conflicts, withSeveralFamilies };
}

function treeBranchOriginIds(graph, reference, origins)
{
    return origins.map(path =>
    {
        let id = reference;
        for (const role of path) id = graph.parents.get(id)?.[role === 'F' ? 0 : 1]?.parent;
        return id || '';
    });
}

function resolveTreeBranches(graph, reference, preset, includeCollateral)
{
    const { origins, levels } = treeBranchPaths(preset);
    const ancestor = new Map(), collateral = new Map(), states = new Map(), transitions = new Map(), links = new Set();
    const originIds = treeBranchOriginIds(graph, reference, origins);
    const split = levels.length;
    const queue = graph.ids.has(reference) ? [{ id: reference, slot: 0, path: '' }] : [];
    const seen = new Set();
    for (let i = 0; i < queue.length; i++)
    {
        const { id, slot, path } = queue[i];
        const stateKey = JSON.stringify([slot, path]);
        const key = JSON.stringify([id, slot, path]);
        if (seen.has(key)) continue;
        seen.add(key);
        if (slot)
        {
            if (!ancestor.has(id)) ancestor.set(id, new Set());
            ancestor.get(id).add(slot);
            if (!states.has(id)) states.set(id, new Set());
            states.get(id).add(stateKey);
        }
        graph.parents.get(id)?.forEach((edge, side) =>
        {
            if (!edge || edge.parent === reference) return;
            const prefix = path === null ? null : path + side;
            const next = prefix === null ? slot : levels[prefix.length - 1][parseInt(prefix, 2)];
            const nextPath = prefix !== null && prefix.length < split ? prefix : null;
            const nextState = JSON.stringify([next, nextPath]);
            for (const family of edge.families)
            {
                links.add(JSON.stringify([edge.parent, id, family]));
                const link = JSON.stringify([edge.parent, id, family, slot, path]);
                if (!transitions.has(link)) transitions.set(link, new Set());
                transitions.get(link).add(nextState);
            }
            queue.push({ id: edge.parent, slot: next, path: nextPath });
        });
    }
    // Resolve descendants from the reference, not from the current viewport
    // or the collateral traversal. Ancestor membership wins if a malformed
    // cyclic graph makes a person both ancestor and descendant.
    const descendants = new Set();
    const descendantWork = graph.ids.has(reference) ? [reference] : [];
    if (descendantWork.length) descendants.add(reference);
    for (let i = 0; i < descendantWork.length; i++)
        for (const child of graph.children.get(descendantWork[i]) || [])
        {
            if (descendants.has(child)) continue;
            descendants.add(child);
            descendantWork.push(child);
        }
    for (const id of ancestor.keys()) descendants.delete(id);
    let collateralVisits = 0;
    if (includeCollateral)
    {
        const work = [...ancestor].flatMap(([id, slots]) => [...slots].map(slot => [id, slot]));
        for (let i = 0; i < work.length; i++)
        {
            const [id, slot] = work[i];
            collateralVisits++;
            for (const child of graph.children.get(id) || [])
            {
                if (child === reference || ancestor.has(child) || descendants.has(child)) continue;
                if (!collateral.has(child)) collateral.set(child, new Set());
                const slots = collateral.get(child);
                if (slots.has(slot)) continue;
                slots.add(slot);
                work.push([child, slot]);
            }
        }
    }
    const referencePartners = graph.partners?.get(reference) || new Set();
    return { reference, referencePartners, origins, originIds, ancestor, descendants, collateral, states, transitions, links,
        visits: seen.size + descendantWork.length + collateralVisits };
}

function treeBranchSceneSlots(scene, resolution)
{
    const candidateStates = new Map(), outgoing = new Map();
    const hasVisualAncestralChild = new Set();
    const people = scene.byOccurrence;
    const work = [];
    for (const family of scene.colorFamilies || [])
        for (const child of family.children)
            for (const parent of family.parents)
            {
                if (!people.has(child) || !people.has(parent)) continue;
                const key = JSON.stringify([people.get(parent).canonicalPersonId || parent,
                    people.get(child).canonicalPersonId || child, family.canonicalId]);
                if (!resolution.links.has(key)) continue;
                hasVisualAncestralChild.add(parent);
                if (!outgoing.has(child)) outgoing.set(child, []);
                outgoing.get(child).push({ parent, family: family.canonicalId });
            }
    for (const card of scene.cards)
    {
        const person = card.canonicalPersonId || card.id;
        if (person === resolution.reference)
        {
            const key = JSON.stringify([0, '']);
            candidateStates.set(card.id, new Set([key]));
            work.push([card.id, key]);
            continue;
        }
        if (resolution.descendants.has(person))
        {
            const key = JSON.stringify(['descendants', null]);
            candidateStates.set(card.id, new Set([key]));
            work.push([card.id, key]);
            continue;
        }
        const ancestorSlots = resolution.ancestor.get(person);
        if (ancestorSlots)
        {
            if (!hasVisualAncestralChild.has(card.id) && !(card.occurrenceCount > 1) && ancestorSlots.size === 1)
            {
                const seedStates = resolution.states?.get(person) || new Set([JSON.stringify([[...ancestorSlots][0], null])]);
                candidateStates.set(card.id, new Set(seedStates));
                for (const stateKey of seedStates) work.push([card.id, stateKey]);
            }
            continue;
        }
        const collateralSlots = resolution.collateral.get(person);
        if (collateralSlots?.size === 1)
        {
            const key = JSON.stringify([[...collateralSlots][0], null]);
            candidateStates.set(card.id, new Set([key]));
            work.push([card.id, key]);
        }
    }
    for (let i = 0; i < work.length; i++)
    {
        const [child, stateKey] = work[i];
        const [slot, path] = JSON.parse(stateKey);
        if (slot === 'descendants') continue;
        const childId = people.get(child).canonicalPersonId || child;
        for (const { parent, family } of outgoing.get(child) || [])
        {
            const person = people.get(parent).canonicalPersonId || parent;
            if (person === resolution.reference) continue;
            const next = resolution.transitions.get(JSON.stringify([person, childId, family, slot, path]));
            for (const nextState of next || [])
            {
                if (!candidateStates.has(parent)) candidateStates.set(parent, new Set());
                if (candidateStates.get(parent).has(nextState)) continue;
                candidateStates.get(parent).add(nextState);
                work.push([parent, nextState]);
            }
        }
    }
    // A shared visual context is unresolved if a participating ancestral child
    // cannot supply a branch. Propagate that uncertainty through connected parents.
    const blocked = new Set([...outgoing.keys()].filter(id => !candidateStates.get(id)?.size));
    for (const child of blocked)
        for (const { parent } of outgoing.get(child) || []) blocked.add(parent);
    const result = new Map();
    for (const [id, stateKeys] of candidateStates)
    {
        if (blocked.has(id)) continue;
        const distinctSlots = new Set();
        for (const stateKey of stateKeys) distinctSlots.add(JSON.parse(stateKey)[0]);
        if (distinctSlots.size === 1)
        {
            const [slot] = distinctSlots;
            result.set(id, slot === 0 ? 'descendants' : slot);
        }
    }
    // A reference partner shares the reference's display category, without
    // seeding descendant or ancestry traversal through the partner.
    for (const card of scene.cards)
        if (resolution.referencePartners?.has(card.canonicalPersonId || card.id))
            result.set(card.id, 'descendants');
    return result;
}

function treeBranchConnectionSlot(endpoints, slots)
{
    const participating = new Set(endpoints.map(id => slots.get(id)).filter(Boolean));
    return participating.size === 1 ? participating.values().next().value : 0;
}

function treeBranchFamilySlot(family, scene, slots, reference, graph)
{
    if (!family?.canonicalId || !family.parents.length) return 0;
    const endpoints = [...family.parents, ...family.children];
    if (endpoints.some(id => !scene.byOccurrence.has(id))) return 0;
    const canonical = id => scene.byOccurrence.get(id).canonicalPersonId || id;
    // Split households represent a specific child group. Ordinary households
    // retain their recorded child evidence even when projection hides the cards.
    const children = family.id === family.canonicalId
        ? graph?.childrenByFamily.get(family.canonicalId) || family.children.map(canonical)
        : family.children.map(canonical);
    const fathers = new Set();
    for (const child of children)
    {
        if (child === reference) return 'descendants';
        const father = graph?.parents.get(child)?.[0];
        if (!father?.families.has(family.canonicalId)) continue;
        for (const id of family.parents)
            if (canonical(id) === father.parent) fathers.add(id);
    }
    const paternalSlot = fathers.size === 1 && slots.get(fathers.values().next().value);
    return paternalSlot || treeBranchConnectionSlot(endpoints, slots);
}

const treeBranchCache = new WeakMap();

function treeColorSettings(projectId, view)
{
    if (!view.colors)
    {
        const reference = sampleData.projects.find(project => project.id === projectId)?.defaultPersonId;
        view.colors = { reference: getPerson(reference)?.projectId === projectId ? reference : '',
            preset: 4, collateral: false, fill: view.colorFill === false ? 'neutral' : 'gender',
            outline: 'gender', connectors: 'neutral', palette: normalizeTreePalette() };
    }
    if (view.colors.reference && getPerson(view.colors.reference)?.projectId !== projectId)
        view.colors.reference = '';
    if (!view.colors.palette) view.colors.palette = normalizeTreePalette();
    return view.colors;
}

function treeBranchColor(slot, role = '')
{
    return 'var(--tree-branch-' + (slot || 'neutral') + role + ')';
}

function treePaletteLinearRgb(color)
{
    return [1, 3, 5].map(offset =>
    {
        const value = parseInt(color.slice(offset, offset + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    });
}

function treePaletteLuminance(color)
{
    const [r, g, b] = treePaletteLinearRgb(color);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function treePaletteContrast(a, b)
{
    const x = treePaletteLuminance(a), y = treePaletteLuminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function treePaletteLabelInk(color)
{
    return treePaletteLuminance(color) > 0.179 ? '#000000' : '#ffffff';
}

// OKLab coordinates; scaling the chromatic axes together preserves hue.
function treePaletteLab(color)
{
    const [r, g, b] = treePaletteLinearRgb(color);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}

function treePaletteTone(lab, lightness, chromaScale, chromaLimit)
{
    const chroma = Math.hypot(lab[1], lab[2]);
    const scale = chroma ? Math.min(chromaScale, chromaLimit / chroma) : 0;
    const rgb = factor =>
    {
        const a = lab[1] * scale * factor, b = lab[2] * scale * factor;
        const l = Math.pow(lightness + 0.3963377774 * a + 0.2158037573 * b, 3);
        const m = Math.pow(lightness - 0.1055613458 * a - 0.0638541728 * b, 3);
        const s = Math.pow(lightness - 0.0894841775 * a - 1.2914855480 * b, 3);
        return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
    };
    const inGamut = values => values.every(value => value >= -1e-7 && value <= 1 + 1e-7);
    let values = rgb(1);
    if (!inGamut(values))
    {
        let low = 0, high = 1;
        for (let i = 0; i < 16; i++)
        {
            const middle = (low + high) / 2;
            if (inGamut(rgb(middle))) low = middle;
            else high = middle;
        }
        values = rgb(low);
    }
    return '#' + values.map(value =>
    {
        value = Math.min(1, Math.max(0, value));
        const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
        return Math.round(encoded * 255).toString(16).padStart(2, '0');
    }).join('');
}

// The square with a person's initials, for tree cards and canvas cards alike:
// a pale tint of the card, with a thin line in a darker shade of the card so
// the square also shows on the palest cards. Black initials are always readable.
function treePaletteInitialsSquare(color)
{
    const fill = '#' + [1, 3, 5].map(offset =>
    {
        const value = parseInt(color.slice(offset, offset + 2), 16);
        return Math.round(value + (255 - value) * 0.65).toString(16).padStart(2, '0');
    }).join('');
    const lab = treePaletteLab(color);
    const chromaLimit = Math.max(0.11, Math.hypot(lab[1], lab[2]));
    let line = color;
    for (let lightness = lab[0]; lightness > 0 && treePaletteContrast(line, color) < 1.5; lightness -= 0.01)
        line = treePaletteTone(lab, lightness, 1.5, chromaLimit);
    return { fill, line, ink: '#000000' };
}

// Shared exact-fill recipe; adapt ink and supporting tones, not the base RGB.
function treePaletteTones(color, theme)
{
    const ink = treePaletteLabelInk(color);
    const lab = treePaletteLab(color);
    const square = treePaletteInitialsSquare(color);
    const dark = theme === 'dark';
    const canvas = dark ? '#0b0f0e' : '#f1f2f3';
    let lightness = lab[0], outline = color;
    for (let step = 0; step < 100 && treePaletteContrast(outline, canvas) < 3.5; step++)
    {
        lightness = Math.max(0, Math.min(1, lightness + (dark ? 0.01 : -0.01)));
        outline = treePaletteTone(lab, lightness, 1, 0.32);
    }
    return { overview: color, detail: color, compact: color, actions: color,
        avatar: square.fill, 'avatar-line': square.line, outline, 'detail-outline': outline, connector: outline, ink };
}

// Tree-only secondary text: use 80% of the contrasting ink when safe.
// Near the contrast boundary, increase the ink contribution instead of
// weakening accessibility. Keep the shared Geneograph paint roles unchanged.
function treeCardSecondaryInk(color, ink = treePaletteLabelInk(color))
{
    for (let percent = 80; percent < 100; percent++)
    {
        const mixed = '#' + [1, 3, 5].map(offset =>
        {
            const base = parseInt(color.slice(offset, offset + 2), 16);
            const foreground = parseInt(ink.slice(offset, offset + 2), 16);
            return Math.round((base * (100 - percent) + foreground * percent) / 100)
                .toString(16).padStart(2, '0');
        }).join('');
        if (treePaletteContrast(color, mixed) >= 4.5) return mixed;
    }
    return ink;
}

function applyTreePalette(runtime, palette)
{
    // Both themes live on the shell; CSS switches aliases without repainting
    // geometry or recomputing colors on viewport gestures.
    if (runtime.appliedPalette === palette) return;
    runtime.appliedPalette = palette;
    setTreePaletteTones(runtime.shell, palette);
}

function setTreePaletteTones(element, palette, keys = Object.keys(palette.light))
{
    for (const theme of ['light', 'dark'])
        for (const key of keys)
        {
            const color = palette[theme][key];
            const prefix = '--tree-palette-' + theme + '-' + key;
            const tones = treePaletteTones(color, theme);
            for (const [role, value] of Object.entries(tones))
                element.style.setProperty(prefix + (role === 'overview' ? '' : '-' + role), value);
            element.style.setProperty(prefix + '-secondary-ink', treeCardSecondaryInk(color, tones.ink));
        }
}

function refreshTreeColors(runtime)
{
    if (!runtime?.scene) return;
    const projectId = runtime.projectId;
    const view = treeProjectViewState(projectId);
    const settings = treeColorSettings(projectId, view);
    const enabled = [settings.fill, settings.outline, settings.connectors].includes('branch');
    applyTreePalette(runtime, settings.palette);
    runtime.workspace.dataset.treeFill = settings.fill;
    runtime.workspace.classList.add('has-color-fill');
    let cache = treeBranchCache.get(view);
    const preferences = treeParentalFamilyOptions(view);
    const shown = enabled ? treeShownParentalFamilies(runtime.scene) : null;
    const choices = known => JSON.stringify([preferences.preferAdoptiveParents, preferences.preferredParentalFamilies,
        [...preferences.temporaryParentalFamilies || []], [...shown].filter(([id]) => known.withSeveralFamilies.has(id)).sort()]);
    if (enabled && (cache?.revision !== prototypeSessionEditRevision || cache.choices !== choices(cache.graph)))
    {
        const graph = treeBranchGraph(getPeople(projectId), centralFamilyRecords().filter(family => family.projectId === projectId),
            { shown, ...preferences });
        if (!cache || graph.key !== cache.graph.key)
        {
            cache = { graph };
            treeBranchCache.set(view, cache);
        }
        cache.revision = prototypeSessionEditRevision;
        cache.choices = choices(graph);
    }
    let result;
    if (enabled)
    {
        const key = JSON.stringify([settings.reference, settings.preset, settings.collateral]);
        if (cache.key !== key)
        {
            cache.result = resolveTreeBranches(cache.graph, settings.reference, settings.preset, settings.collateral);
            cache.key = key;
        }
        result = cache.result;
    }
    if (runtime.branchScene !== runtime.scene || runtime.branchResult !== result)
    {
        runtime.branchScene = runtime.scene;
        runtime.branchResult = result;
        runtime.branchSlots = result ? treeBranchSceneSlots(runtime.scene, result) : new Map();
        runtime.branchFamilySlots = new Map();
        runtime.branchGraph = result ? cache.graph : null;
    }
    runtime.branchSettings = settings;
    paintTreeColors(runtime);
}

function paintTreeCardColors(card, { fill, outline }, slot = 0)
{
    const category = (mode, role = '') => mode === 'gender' ? 'var(--tree-gender-tone' + role + ')'
        : treeBranchColor(mode === 'branch' ? slot : 0, role);
    for (const role of ['', '-detail', '-compact', '-actions', '-avatar', '-avatar-line', '-ink', '-secondary-ink'])
        card.style.setProperty('--tree-card-category' + role, category(fill, role));
    card.style.setProperty('--tree-outline-category', category(outline, '-outline'));
    card.style.setProperty('--tree-outline-detail-category', category(outline, '-detail-outline'));
}

function paintTreeColors(runtime)
{
    const settings = runtime.branchSettings;
    if (!settings) return;
    for (const card of runtime.cards.children)
    {
        const slot = runtime.branchSlots.get(card.__data__.id);
        const stamp = [settings.fill, settings.outline, slot, state.language].join('|');
        if (card.treeColorStamp === stamp && card.style.getPropertyValue('--tree-card-category')) continue;
        card.treeColorStamp = stamp;
        paintTreeCardColors(card, settings, slot);
        card.dataset.branchSlot = slot || '';
        if (settings.fill === 'branch' || settings.outline === 'branch')
            card.setAttribute('aria-description', slot === 'descendants' ? i18nT('tree:branch.referenceDescendants')
                : slot ? i18nT('tree:branch.slot', { slot }) : i18nT('tree:branch.neutral'));
        else card.removeAttribute('aria-description');
    }
    for (const node of runtime.lines.children)
    {
        const route = node.__data__;
        let slot = 0;
        if (settings.connectors === 'branch')
        {
            const id = route.familyOccurrenceId;
            const family = runtime.scene.colorFamilyById.get(id);
            if (family && family.canonicalId === route.familyId)
            {
                const slots = runtime.branchFamilySlots;
                if (!slots.has(id)) slots.set(id, treeBranchFamilySlot(family, runtime.scene, runtime.branchSlots,
                    runtime.branchResult?.reference, runtime.branchGraph));
                slot = slots.get(id);
            }
        }
        if (node.treeBranchSlot === slot) continue;
        node.treeBranchSlot = slot;
        node.style.setProperty('--tree-branch-stroke', treeBranchColor(slot, '-connector'));
    }
}
