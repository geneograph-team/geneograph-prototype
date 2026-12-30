// Scene keys refer to model records. Camera projection is independent of the
// DOM and Canvas representations that currently paint the viewport.
const GENEO_CARD_PATCH_LIMIT = 32;
const GENEO_CARD_BUDGET_MS = 5;
const GENEO_EDGE_PATCH_LIMIT = 128;

function geneoCompareConnectorEntries(scene, first, second, selected)
{
    const rank = entry => entry.busIds ? -1 : entry.connection?.kind === 'family-partner' ? 2 : selected.has(entry.key) ? 1 : 0;
    const order = entry => scene.connectionOrder.get(entry.key) ?? scene.edgeOrder.get(entry.key);
    return geneoLinePosition(scene.raisedLines, first) - geneoLinePosition(scene.raisedLines, second)
        || rank(first) - rank(second) || order(first) - order(second);
}

function geneoConnectorCanvasPlan(scene, camera, visible, pinned, selected)
{
    if (!scene.svg) return { runs: [] };
    const entries = [];
    // Pinned lines have page elements for their controls, but are painted with the others.
    let painted = false;
    for (const item of visible)
    {
        const entry = scene.edgeEntries.get(item.key);
        if (!entry?.stroke) continue;
        painted = true;
        if (!pinned.has(entry.key)) entries.push(entry);
    }
    if (!painted) return { runs: [] };
    entries.sort((first, second) => geneoCompareConnectorEntries(scene, first, second, selected));
    return { runs: [{ bottom: true, entries }] };
}

function geneoPaintConnectorCanvas(scene, camera, runs)
{
    if (typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.ensureReady(scene))
    {
        const ok = GeneoPixiRenderer.presentEdges(scene, camera, runs);
        scene.edgeHitContext = GeneoPixiRenderer.ensureHitContext(scene);
        scene.edgeStrokeWrites = 0;
        scene.edgeCanvasUnavailable = false;
        const complete = ok && runs.length > 0;
        scene.canvasEdges = new Set(complete ? runs.flatMap(run => run.entries.map(entry => entry.key)) : []);
        return complete;
    }
    scene.edgeStrokeWrites = 0;
    scene.edgeCanvasUnavailable = runs.length > 0;
    scene.canvasEdges = new Set();
    return false;
}

const GENEO_PERSON_DETAIL_STAGES = ['marker', 'label', 'thumbnail', 'identity', 'compact', 'short', 'full'];
const GENEO_PERSON_DETAIL_MIN = [0, 24, 42, 64, 86, 122, 176];


function geneoObjectDetailStage(node, scale, previous, enabled = true, chart = false)
{
    if (!enabled || node.type === 'drawing') return 'full';
    const size = Math.min(node.width, node.height * 2) * scale;
    if (node.type !== 'person')
    {
        if (!['text', 'sticky', 'shape', 'panel', 'image'].includes(node.type)) return 'full';
        if (size < (previous === 'marker' ? 22 : 18)) return 'marker';
        return node.type === 'image' || size >= (previous === 'full' ? 55 : 65) ? 'full' : 'short';
    }
    if (chart) return scenePersonCardDetail(node.width * scale, node.height * scale);
    const before = GENEO_PERSON_DETAIL_STAGES.indexOf(previous);
    let next = 0;
    for (let i = 1; i < GENEO_PERSON_DETAIL_MIN.length; i++)
    {
        const threshold = GENEO_PERSON_DETAIL_MIN[i] * (before < 0 ? 1 : before >= i ? .9 : 1.1);
        if (size < threshold) break;
        next = i;
    }
    return GENEO_PERSON_DETAIL_STAGES[next];
}

// Export-only direct-canvas card painter used by geneograph-export.js.
function geneoDrawFallbackPerson(context, node, person, paint, diagram, descriptor = null, paintState = null)
{
    if (!person && !descriptor?.person) return false;
    const info = descriptor?.person || geneoFallbackPersonDescriptor(node, person, paint, diagram);
    const setFont = font =>
    {
        if (!paintState || paintState.lastFont !== font)
        {
            context.font = font.replace(/Inter,.*/, GENEO_EXPORT_FONT_STACK);
            if (paintState) paintState.lastFont = font;
        }
    };
    if (info.showPhoto)
    {
        const avatarW = info.avatarSize;
        const avatarH = info.avatarHeight || info.avatarSize;
        context.fillStyle = info.avatarFill;
        context.beginPath();
        context.roundRect(info.avatarX, info.avatarY, avatarW, avatarH, info.avatarCorners || info.avatarRadius);
        context.fill();
        geneoStrokeSquareLine(context, info.avatarLine, info.avatarX, info.avatarY, avatarW, avatarH, info.avatarCorners || info.avatarRadius);
        context.fillStyle = info.avatarInk;
        setFont(info.initialsFont);
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(info.initials, info.avatarX + avatarW / 2, info.avatarY + avatarH / 2, avatarW);
    }
    if (info.divider)
    {
        context.save();
        context.strokeStyle = info.divider.color;
        context.lineWidth = 1;
        context.setLineDash([]);
        context.beginPath();
        context.moveTo(info.divider.x1, info.divider.y);
        context.lineTo(info.divider.x2, info.divider.y);
        context.stroke();
        context.restore();
    }
    if (info.chartRows)
    {
        for (const row of geneoExportChartRows(info.chartRows))
        {
            context.textAlign = row.align;
            context.textBaseline = 'middle';
            context.fillStyle = row.color;
            setFont(row.weight + ' ' + row.size + 'px Inter, system-ui, sans-serif');
            context.fillText(row.text, row.x, row.y, row.available);
        }
    }
    else
    {
        context.textAlign = info.align;
        context.textBaseline = 'middle';
        context.fillStyle = info.textColor;
        setFont(info.nameFont);
        context.fillText(info.nameText, info.nameX, info.nameY, info.available);
    }
    const badge = info.occurrence;
    if (badge)
    {
        context.fillStyle = badge.fill;
        context.beginPath();
        context.roundRect(badge.x, badge.y, badge.width, badge.height, badge.height / 2);
        context.fill();
        geneoStrokeSquareLine(context, badge.line, badge.x, badge.y, badge.width, badge.height, badge.height / 2);
        context.fillStyle = badge.ink;
        setFont('600 ' + badge.size + 'px Inter, system-ui, sans-serif');
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(badge.text, badge.x + badge.width / 2, badge.y + badge.height / 2);
    }
    return true;
}

// The thin line just inside the initials square and the duplicate-card count.
function geneoStrokeSquareLine(context, color, x, y, width, height, radii)
{
    const inner = radius => Math.max(0, radius - .75);
    context.save();
    context.strokeStyle = color;
    context.lineWidth = 1.5;
    context.setLineDash([]);
    context.beginPath();
    context.roundRect(x + .75, y + .75, Math.max(0, width - 1.5), Math.max(0, height - 1.5),
        Array.isArray(radii) ? radii.map(inner) : inner(radii));
    context.stroke();
    context.restore();
}

let geneoChartMeasureContext;
function geneoChartMeasureText(text, size, weight)
{
    if (typeof GeneoPixiRenderer !== 'undefined' && typeof GeneoPixiRenderer.measureBoardText === 'function')
    {
        const measured = GeneoPixiRenderer.measureBoardText(text, size, weight, true);
        if (Number.isFinite(measured)) return measured;
    }
    geneoChartMeasureContext ??= typeof document !== 'undefined' ? document.createElement('canvas').getContext?.('2d') : null;
    if (!geneoChartMeasureContext?.measureText) return Array.from(text).length * size * .6;
    geneoChartMeasureContext.font = weight + ' ' + size + 'px Inter, system-ui, sans-serif';
    return geneoChartMeasureContext.measureText(text).width;
}

// Exported text can be slightly narrower or wider than the canvas's own letter shapes. A name
// and the maiden name or date beside it keep their gap by using the widths of the export font.
let geneoExportMeasureContext;
function geneoExportChartRows(rows)
{
    geneoExportMeasureContext ??= document.createElement('canvas').getContext('2d');
    const measure = row =>
    {
        geneoExportMeasureContext.font = row.weight + ' ' + row.size + 'px ' + GENEO_EXPORT_FONT_STACK;
        return geneoExportMeasureContext.measureText(row.text).width;
    };
    const placed = rows.map(row => ({ ...row }));
    placed.forEach((row, index) =>
    {
        const previous = placed[index - 1];
        if (!row.inlineWithPrev || !previous) return;
        const gap = row.inlineGap ?? row.customGap ?? Math.max(6, Math.round(previous.size * 0.32));
        if (row.align === 'right')
        {
            previous.x = row.x - measure(row) - gap;
            return;
        }
        const width = measure(previous);
        if (row.pairAlign === 'center')
            previous.x = row.laneLeft + Math.max(0, (row.laneWidth - width - gap - measure(row)) / 2);
        row.x = previous.x + width + gap;
    });
    return placed;
}

function geneoFormatDetailsEventDate(vital, compact = false)
{
    if (!vital) return '';
    if (typeof normalizeGenealogyDateInput !== 'function')
        return typeof geneoPersonCardVitalDateLabel === 'function' ? geneoPersonCardVitalDateLabel(vital, compact ? 'years' : 'full') : '';
    const date = normalizeGenealogyDateInput(vital);
    if (date.state !== 'known') return date.state === 'unparsed' ? date.originalText : '';
    const language = typeof state !== 'undefined' ? state.language : 'en';
    if (compact) return sceneCompactDateText(date, language);
    return typeof genealogyDateDisplay === 'function' ? genealogyDateDisplay(date, language) : '';
}

function geneoDetailsCardDescriptor(node, person, paint, diagram, settings, info, metrics, { unboundedHeight = false } = {})
{
    const { x, y, width, height } = node;
    const { detail } = metrics;
    const full = detail === 'full';
    const pad = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.padding : 14;
    const contentGap = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.contentGap : 12;
    const lineHeight = 1.3;
    const dividerGap = 10;
    const eventGap = 8;
    const names = geneoPersonDisplayNames(person);
    const compactName = names.first || names.middle || names.last
        ? [names.first, names.middle, names.last].filter(Boolean).join(' ')
        : info.nameText;
    const nameText = full ? info.nameText : compactName;
    const maiden = settings.fields.maidenName && person.gender !== 'male' && names.maiden
        && names.maiden.localeCompare(names.last, undefined, { sensitivity: 'accent' }) !== 0 ? '(' + names.maiden + ')' : '';
    const nameSize = full ? settings.nameFontSize : geneoPersonLevelFontSize(metrics.name, settings.nameFontSize, 18);
    const detailSize = full ? settings.detailsFontSize : geneoPersonLevelFontSize(metrics.dates, settings.detailsFontSize, 16);
    const maidenSize = full ? detailSize : Math.round(nameSize * 0.9);
    const secondary = typeof geneoPersonSecondaryInk === 'function'
        ? geneoPersonSecondaryInk(paint, diagram, true) : info.textColor;
    const dividerColor = typeof geneoPaintCssColor === 'function' && paint?.text?.color
        ? geneoPaintCssColor({ color: paint.text.color, opacity: 18, enabled: true })
        : 'rgba(128, 128, 128, 0.22)';
    const measure = (size, weight) => value => geneoChartMeasureText(value, size, weight);
    const nameMeasure = measure(nameSize, metrics.weight);
    const maidenMeasure = measure(maidenSize, 500);
    const labelMeasure = measure(detailSize, 600);
    const valMeasure = measure(detailSize, 450);

    const photo = info.showPhoto;
    const photoSize = !photo ? 0
        : Math.max(0, Math.round(Math.min(
            geneoPersonCardPhotoBaseSize(settings),
            Math.max(0, width - 145),
            unboundedHeight ? Infinity : Math.max(48, height - pad * 2)
        )));
    const right = settings.photoAlignment === 'right';
    const headerLeft = x + pad + (photo && !right ? photoSize + contentGap : 0);
    const headerWidth = Math.max(1, width - pad * 2 - (photo ? photoSize + contentGap : 0));
    const headerAlign = settings.nameAlignment || 'left';
    const eventAlign = settings.alignment || 'left';
    const factsLeft = x + pad;
    const factsWidth = Math.max(1, width - pad * 2);

    const nameLines = scenePersonCardNameLines(nameText, headerWidth, unboundedHeight ? 6 : 4, nameMeasure);
    const headerRows = [];
    for (const text of nameLines)
        headerRows.push({ text, size: nameSize, weight: metrics.weight, color: info.textColor, role: 'name', gap: 0, height: nameSize * lineHeight });
    const inlineGap = Math.max(6, Math.round(nameSize * 0.32));
    if (maiden)
    {
        const maidenLines = scenePersonCardNameLines(maiden, headerWidth, 1, maidenMeasure);
        const maidenFitsFull = maidenLines.length === 1 && maidenLines[0] === maiden;
        const inlineMaiden = maidenFitsFull && nameLines.length > 0
            && nameMeasure(nameLines.at(-1)) + inlineGap + maidenMeasure(maiden) <= headerWidth;
        if (inlineMaiden)
        {
            headerRows.push({
                text: maiden, size: maidenSize, weight: 500, color: secondary, role: 'maiden',
                gap: 0, height: maidenSize * lineHeight, inlineWithPrev: true,
                prevWidth: nameMeasure(nameLines.at(-1)), selfWidth: maidenMeasure(maiden),
                customGap: inlineGap
            });
        }
        else if (full && maidenLines.length)
        {
            headerRows.push({ text: maidenLines[0], size: maidenSize, weight: 500, color: secondary, role: 'maiden', gap: 0, height: maidenSize * lineHeight });
        }
    }

    const factsRows = [];
    const placeFn = key => geneoPersonPlaceLabel(person[key], person, key);
    const compactDates = !full || settings.dateFormat === 'years';
    const birthDate = settings.fields.dates ? geneoFormatDetailsEventDate(person.birth, compactDates) : '';
    const birthPlace = full && settings.fields.birthPlace ? placeFn('birth') : '';
    const rawDeathDate = settings.fields.dates ? geneoFormatDetailsEventDate(person.death, compactDates) : '';
    const rawDeathPlace = full && settings.fields.deathPlace ? placeFn('death') : '';
    const livingStatus = typeof normalizeLivingStatus === 'function' ? normalizeLivingStatus(person.livingStatus) : (person.livingStatus || 'Unknown');
    const allowDeath = livingStatus !== 'Living' || Boolean(rawDeathDate || rawDeathPlace);
    const deathDate = allowDeath ? rawDeathDate : '';
    const deathPlace = allowDeath ? rawDeathPlace : '';
    const events = [];
    if (birthDate || birthPlace) events.push({ label: i18nT('people:common.birth'), date: birthDate, place: birthPlace });
    if (deathDate || deathPlace) events.push({ label: i18nT('people:common.death'), date: deathDate, place: deathPlace });

    const sepGap = Math.max(4, Math.round(detailSize * 0.25));
    for (const [evIndex, ev] of events.entries())
    {
        const gapBefore = evIndex > 0 ? eventGap : 0;
        const inlineLabel = ev.label + ' ·';
        const inlineLabelW = labelMeasure(inlineLabel);
        if (ev.date)
        {
            const inlineW = valMeasure(ev.date);
            if (inlineLabelW + sepGap + inlineW <= factsWidth)
            {
                factsRows.push({ text: inlineLabel, size: detailSize, weight: 600, color: secondary, role: 'event-label', gap: gapBefore, height: detailSize * lineHeight });
                factsRows.push({
                    text: ev.date, size: detailSize, weight: 450, color: secondary, role: 'event-date',
                    gap: 0, height: detailSize * lineHeight, inlineWithPrev: true,
                    prevWidth: inlineLabelW, selfWidth: inlineW, customGap: sepGap
                });
            }
            else
            {
                const words = ev.date.split(/\s+/u).filter(Boolean);
                let firstLine = '';
                let splitIdx = 0;
                for (let i = 0; i < words.length; i++)
                {
                    const cand = firstLine ? firstLine + ' ' + words[i] : words[i];
                    if (inlineLabelW + sepGap + valMeasure(cand) <= factsWidth)
                    {
                        firstLine = cand;
                        splitIdx = i + 1;
                    }
                    else break;
                }
                if (firstLine)
                {
                    factsRows.push({ text: inlineLabel, size: detailSize, weight: 600, color: secondary, role: 'event-label', gap: gapBefore, height: detailSize * lineHeight });
                    factsRows.push({
                        text: firstLine, size: detailSize, weight: 450, color: secondary, role: 'event-date',
                        gap: 0, height: detailSize * lineHeight, inlineWithPrev: true,
                        prevWidth: inlineLabelW, selfWidth: valMeasure(firstLine), customGap: sepGap
                    });
                    const rest = words.slice(splitIdx).join(' ');
                    if (rest)
                    {
                        for (const line of scenePersonCardNameLines(rest, factsWidth, 4, valMeasure))
                            factsRows.push({ text: line, size: detailSize, weight: 450, color: secondary, role: 'event-date', gap: 0, height: detailSize * lineHeight });
                    }
                }
                else
                {
                    factsRows.push({ text: ev.label, size: detailSize, weight: 600, color: secondary, role: 'event-label', gap: gapBefore, height: detailSize * lineHeight });
                    for (const line of scenePersonCardNameLines(ev.date, factsWidth, 4, valMeasure))
                        factsRows.push({ text: line, size: detailSize, weight: 450, color: secondary, role: 'event-date', gap: 0, height: detailSize * lineHeight });
                }
            }
            if (ev.place)
            {
                for (const line of scenePersonCardNameLines(ev.place, factsWidth, 8, valMeasure))
                    factsRows.push({ text: line, size: detailSize, weight: 450, color: secondary, role: 'event-place', gap: 0, height: detailSize * lineHeight });
            }
        }
        else if (ev.place)
        {
            const inlineW = valMeasure(ev.place);
            if (inlineLabelW + sepGap + inlineW <= factsWidth)
            {
                factsRows.push({ text: inlineLabel, size: detailSize, weight: 600, color: secondary, role: 'event-label', gap: gapBefore, height: detailSize * lineHeight });
                factsRows.push({
                    text: ev.place, size: detailSize, weight: 450, color: secondary, role: 'event-place',
                    gap: 0, height: detailSize * lineHeight, inlineWithPrev: true,
                    prevWidth: inlineLabelW, selfWidth: inlineW, customGap: sepGap
                });
            }
            else
            {
                factsRows.push({ text: ev.label, size: detailSize, weight: 600, color: secondary, role: 'event-label', gap: gapBefore, height: detailSize * lineHeight });
                for (const line of scenePersonCardNameLines(ev.place, factsWidth, 8, valMeasure))
                    factsRows.push({ text: line, size: detailSize, weight: 450, color: secondary, role: 'event-place', gap: 0, height: detailSize * lineHeight });
            }
        }
    }

    const rowsBlockHeight = items => items.reduce((sum, row) => sum + (row.inlineWithPrev ? 0 : row.height + row.gap), 0);
    const headerTextHeight = rowsBlockHeight(headerRows);
    const headerHeight = Math.max(photoSize, headerTextHeight);
    const factsHeight = rowsBlockHeight(factsRows);
    const hasEvents = factsRows.length > 0;
    const totalContentHeight = hasEvents ? headerHeight + dividerGap * 2 + 1 + factsHeight : headerHeight;
    const naturalHeight = Math.ceil(totalContentHeight + pad * 2);
    if (unboundedHeight) return { naturalHeight };

    const anchorX = (laneLeft, laneWidth, alignMode) =>
        laneLeft + (alignMode === 'center' ? laneWidth / 2 : alignMode === 'right' ? laneWidth : 0);

    const positionBlock = (items, startTop, laneLeft, laneWidth, alignMode) =>
    {
        let top = startTop;
        const positioned = [];
        for (const row of items)
        {
            if (row.inlineWithPrev && positioned.length)
            {
                const prev = positioned.at(-1);
                const prevW = row.prevWidth ?? measure(prev.size, prev.weight)(prev.text);
                const selfW = row.selfWidth ?? measure(row.size, row.weight)(row.text);
                const gap = row.customGap ?? Math.max(6, Math.round(prev.size * 0.32));
                const baselineShift = (prev.size - row.size) * 0.08;
                if (alignMode === 'center')
                {
                    const startX = laneLeft + Math.max(0, (laneWidth - (prevW + gap + selfW)) / 2);
                    prev.x = startX;
                    prev.align = 'left';
                    prev.available = Math.max(prevW, laneWidth - selfW - gap);
                    positioned.push({
                        ...row, lane: Math.max(selfW, laneWidth - prevW - gap),
                        x: startX + prevW + gap, y: prev.y + baselineShift, align: 'left',
                        available: Math.max(selfW, laneWidth - prevW - gap),
                        pairAlign: 'center', laneLeft, laneWidth, inlineGap: gap
                    });
                }
                else if (alignMode === 'right')
                {
                    prev.x = laneLeft + laneWidth - selfW - gap;
                    prev.align = 'right';
                    prev.available = Math.max(1, laneWidth - selfW - gap);
                    positioned.push({
                        ...row, lane: selfW, x: laneLeft + laneWidth,
                        y: prev.y + baselineShift, align: 'right',
                        available: Math.max(selfW, laneWidth - prevW - gap),
                        pairAlign: 'right', laneLeft, laneWidth, inlineGap: gap
                    });
                }
                else
                {
                    prev.x = laneLeft;
                    prev.align = 'left';
                    prev.available = Math.max(prevW, laneWidth - selfW - gap);
                    positioned.push({
                        ...row, lane: Math.max(1, laneWidth - prevW - gap),
                        x: laneLeft + prevW + gap, y: prev.y + baselineShift, align: 'left',
                        available: Math.max(1, laneWidth - prevW - gap),
                        pairAlign: 'left', laneLeft, laneWidth, inlineGap: gap
                    });
                }
                continue;
            }
            top += row.gap;
            const rowY = top + row.height / 2;
            top += row.height;
            positioned.push({
                ...row, lane: laneWidth, laneLeft, laneWidth,
                x: anchorX(laneLeft, laneWidth, alignMode), y: rowY, align: alignMode, available: laneWidth
            });
        }
        return positioned;
    };

    const center = y + height / 2;
    const headerTop = Math.max(y + pad, center - totalContentHeight / 2);
    const avatarX = right ? x + width - pad - photoSize : x + pad;
    // Header rows that do not fit are dropped below, so the photo is kept inside the card
    // rather than centered on rows that are not drawn (#953).
    const avatarY = Math.min(headerTop + Math.max(0, (headerHeight - photoSize) / 2), y + height - pad - photoSize);
    const headerTextTop = headerTop + Math.max(0, (headerHeight - headerTextHeight) / 2);
    let positionedHeader = positionBlock(headerRows, headerTextTop, headerLeft, headerWidth, headerAlign);
    const maxBottom = y + height - pad + 1;
    positionedHeader = positionedHeader.filter(row => row.y + row.height / 2 <= maxBottom);

    let divider = null;
    let positionedFacts = [];
    if (hasEvents)
    {
        const dividerY = Math.round(headerTop + headerHeight + dividerGap) + 0.5;
        const factsTop = headerTop + headerHeight + dividerGap * 2 + 1;
        const allFacts = positionBlock(factsRows, factsTop, factsLeft, factsWidth, eventAlign);
        let truncated = false;
        for (const row of allFacts)
        {
            if (row.y + row.height / 2 <= maxBottom) positionedFacts.push(row);
            else
            {
                truncated = true;
                break;
            }
        }
        if (truncated && positionedFacts.length)
        {
            const last = positionedFacts.at(-1);
            if (last && !last.text.endsWith('…'))
            {
                const rowMeasure = measure(last.size, last.weight);
                last.text = scenePersonCardEllipsize(last.text + '…', last.available, rowMeasure);
            }
        }
        if (positionedFacts.length)
            divider = { x1: factsLeft, x2: factsLeft + factsWidth, y: dividerY, color: dividerColor };
    }

    let chartRows = [...positionedHeader, ...positionedFacts];
    const cornerBadge = info.occurrence;
    if ((metrics.actionsVisible || cornerBadge) && chartRows.length)
    {
        const actionsOnLeft = right && photoSize > 0;
        const actionSpan = 2 * metrics.actions + 12;
        const actionTop = metrics.actionsVisible ? y + height - metrics.actions - 6 - 2 : Infinity;
        const actionEdge = actionsOnLeft ? x + actionSpan + 2 : x + width - actionSpan - 2;
        const laneFor = row =>
        {
            let laneLeft = row.laneLeft, laneRight = row.laneLeft + row.laneWidth;
            if (row.y + row.height / 2 > actionTop)
            {
                if (actionsOnLeft) laneLeft = Math.max(laneLeft, actionEdge);
                else laneRight = Math.min(laneRight, actionEdge);
            }
            if (cornerBadge && row.y - row.height / 2 < cornerBadge.y + cornerBadge.height
                && row.y + row.height / 2 > cornerBadge.y)
                laneRight = Math.min(laneRight, cornerBadge.x - 6);
            return { left: laneLeft, width: Math.max(1, laneRight - laneLeft) };
        };
        chartRows = chartRows.map((row, index) =>
        {
            const lane = laneFor(row);
            if (lane.left === row.laneLeft && lane.width === row.laneWidth) return row;
            if (row.inlineWithPrev && index > 0)
            {
                const gap = row.inlineGap ?? Math.max(4, Math.round(row.size * 0.25));
                const prev = chartRows[index - 1];
                const prevW = measure(prev.size, prev.weight)(prev.text);
                const avail = Math.max(1, lane.width - prevW - gap);
                return {
                    ...row, lane: avail, available: avail, laneLeft: lane.left, laneWidth: lane.width,
                    x: lane.left + prevW + gap, align: 'left', pairAlign: 'left',
                    text: scenePersonCardEllipsize(row.text, avail, measure(row.size, row.weight))
                };
            }
            const end = lane.left + lane.width;
            const rowAlign = row.align || eventAlign;
            const anchoredWidth = row.x < lane.left || row.x > end ? 0
                : rowAlign === 'center' ? 2 * Math.min(row.x - lane.left, end - row.x)
                    : rowAlign === 'right' ? row.x - lane.left : end - row.x;
            const rowMeasure = measure(row.size, row.weight);
            if (rowMeasure(row.text) <= anchoredWidth)
                return { ...row, available: anchoredWidth, lane: anchoredWidth };
            return {
                ...row, x: anchorX(lane.left, lane.width, rowAlign), available: lane.width, lane: lane.width,
                text: scenePersonCardEllipsize(row.text, lane.width, rowMeasure)
            };
        });
    }

    const pair = [names.first, names.last || names.maiden].filter(Boolean)
        .map(value => Array.from(value.toLocaleUpperCase())[0]).join('') || info.initials || '?';
    return {
        ...info, chart: true, chartStage: detail, chartKey: metrics.key, chartRows, divider,
        showPhoto: photoSize > 0, avatarX, avatarY, avatarSize: photoSize,
        avatarHeight: photoSize, height: photoSize, avatarCorners: null,
        avatarRadius: Math.min(7, photoSize / 2),
        initials: pair,
        initialsFont: '700 ' + Math.min(metrics.initials, photoSize * .65) + 'px Inter, system-ui, sans-serif',
        initialsSize: Math.min(metrics.initials, photoSize * .65), initialsWeight: 700,
        nameText, nameFont: metrics.weight + ' ' + nameSize + 'px Inter, system-ui, sans-serif',
        nameX: chartRows[0]?.x ?? x + width / 2, nameY: chartRows[0]?.y ?? center,
        available: chartRows[0]?.available ?? headerWidth, align: headerAlign, weight: metrics.weight, detailsFontSize: detailSize
    };
}

function geneoDetailsAutoHeight(node, person, diagram)
{
    if (!node || !person) return node?.height || 240;
    const settings = geneoPersonCardEffectiveSettings(node, diagram, person);
    const paint = typeof geneoResolveVisibleNodeAppearance === 'function'
        ? geneoResolveVisibleNodeAppearance(node, diagram, person) : null;
    const info = {
        showPhoto: Boolean(settings.fields?.photo),
        textColor: typeof geneoPaintCssColor === 'function' && paint?.text ? geneoPaintCssColor(paint.text) : '#1F262A',
        nameText: geneoPersonCardDisplayName(person, settings.nameFormat),
        align: settings.nameAlignment || 'left'
    };
    const metrics = sceneChartCardMetrics(node.width, node.height, 'full', 1, false);
    const result = geneoDetailsCardDescriptor(node, person, paint, diagram, settings, info, metrics, { unboundedHeight: true });
    return result?.naturalHeight || node.height || 240;
}

// Fit to content (#962), measured with the card's own full-detail layout: the narrowest
// width, up to one and a half times the style's default, that keeps the name on its
// fewest lines with nothing cut short, then the shortest height that still shows every
// row and the whole photo inside the padding.
function geneoPersonCardFitSize(node, person, diagram)
{
    const geometry = geneoPersonCardGeometry(node, diagram);
    const paint = geneoResolveVisibleNodeAppearance(node, diagram, person);
    const linkStatus = geneoNodeLinkStatus(node, diagram, person);
    const pad = SCENE_CHART_CARD_GEOMETRY.padding;
    const layout = (width, height) =>
    {
        const probe = { ...node, x: 0, y: 0, width, height };
        const info = geneoFallbackPersonDescriptor(probe, person, paint, diagram,
            sceneChartCardMetrics(width, height, 'full', 1, false), 'full', linkStatus);
        const rows = info.chartRows || [];
        return {
            text: rows.map(row => row.role + ':' + row.text).join('|'),
            names: rows.filter(row => row.role === 'name').length,
            cut: rows.some(row => row.text.endsWith('…')),
            photo: info.showPhoto ? info.avatarSize : 0,
            inside: rows.every(row => row.y - row.height / 2 >= pad - 1 && row.y + row.height / 2 <= height - pad + 1)
                && (!info.showPhoto || info.avatarY + (info.avatarHeight || info.avatarSize) <= height + .5)
        };
    };
    const step = diagram.canvas.snapToGrid ? GENEO_GRID_SIZE : 10;
    const snap = (value, max) => Math.min(max, Math.ceil(value / step) * step);
    const widestFit = Math.min(geometry.maxWidth, geometry.width * 1.5);
    let best = null;
    for (let width = snap(geometry.minWidth, widestFit); width <= widestFit; width += step)
    {
        const tall = layout(width, geometry.maxHeight);
        if (!best || !tall.cut && (best.tall.cut || tall.names < best.tall.names)) best = { width, tall };
    }
    const { width, tall } = best;
    let height = snap(geneoPersonCardMinimumSize(node, width, diagram).height, geometry.maxHeight);
    while (height < geometry.maxHeight)
    {
        const candidate = layout(width, height);
        if (candidate.inside && candidate.text === tall.text && candidate.photo === tall.photo) break;
        height = snap(height + 2, geometry.maxHeight);
    }
    return { width, height };
}

// Semantic levels enlarge card text from the 18px name and 16px details a
// card has at full detail; a card set larger or smaller keeps that ratio.
function geneoPersonLevelFontSize(levelSize, authoredSize, baseSize)
{
    const ratio = Number(authoredSize) > 0 ? Number(authoredSize) / baseSize : 1;
    return Math.max(1, Math.round(levelSize * ratio));
}

function geneoChartCardDescriptor(node, person, paint, diagram, settings, info, metrics)
{
    const { x, y, width, height } = node;
    metrics ||= sceneChartCardMetrics(width, height, 'full');
    const { detail } = metrics;
    if (settings.style === 'details' && (detail === 'full' || detail === 'short'))
        return geneoDetailsCardDescriptor(node, person, paint, diagram, settings, info, metrics);
    const full = detail === 'full', dated = ['full', 'short', 'compact'].includes(detail);
    const overview = ['label', 'marker'].includes(detail);
    const names = geneoPersonDisplayNames(person);
    const given = names.first || info.nameText;
    const family = names.last || names.maiden;
    const maiden = settings.fields.maidenName && person.gender !== 'male' && names.maiden
        && names.maiden.localeCompare(names.last, undefined, { sensitivity: 'accent' }) !== 0 ? '(' + names.maiden + ')' : '';
    const shortenedGiven = typeof sceneShortenGivenAndMiddle === 'function'
        ? sceneShortenGivenAndMiddle(names.first, names.middle)
        : given;
    const identity = shortenedGiven ? [shortenedGiven, family].filter(Boolean).join(' ') : info.nameText;
    const pair = [names.first, family].filter(Boolean).map(value => Array.from(value.toLocaleUpperCase())[0]).join('') || '?';
    const compactName = names.first || names.middle || names.last
        ? [names.first, names.middle, names.last].filter(Boolean).join(' ')
        : info.nameText;
    const isCompactBleed = settings.style === 'compact';
    const isPortrait = settings.style === 'portrait';
    const cleanFirst = String(names.first || '').replace(/\([^)]*\)/gu, ' ').trim() || given;
    const portraitIdentity = [cleanFirst, family].filter(Boolean).join(' ') || info.nameText;
    const nameText = full ? info.nameText : ['short', 'compact'].includes(detail)
        ? compactName : detail === 'identity' ? (isPortrait ? portraitIdentity : identity)
            : detail === 'label' ? (metrics.labelInitials ? pair : isPortrait ? portraitIdentity : given) : given;
    let nameSize = full ? settings.nameFontSize : geneoPersonLevelFontSize(
        isPortrait && detail === 'thumbnail' ? Math.round(metrics.name * 0.8)
            : isPortrait && detail === 'label' && !metrics.labelInitials ? Math.max(33, Math.round(metrics.name * 0.82))
                : metrics.name, settings.nameFontSize, 18);
    const dateSize = full ? settings.detailsFontSize : geneoPersonLevelFontSize(metrics.dates, settings.detailsFontSize, 16);
    const pad = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.padding : 14;
    const contentGap = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.contentGap : 12;
    const thumbBoost = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.thumbnailAvatarBoost : 14;
    const photo = info.showPhoto && !overview;
    const bleedInset = isCompactBleed && paint?.stroke?.enabled ? (paint.strokeWidth || 1) : 0;
    const portraitTarget = isPortrait && photo ? geneoPersonCardPhotoBaseSize(settings) : 0;
    const portraitMaxWidth = isPortrait && photo ? Math.max(0, width - pad * 2) : 0;
    const portraitInnerHeight = Math.max(0, height - pad * 2);
    // A portrait keeps one photo size for every card of the same size, whatever
    // the name; the name takes at most two lines below it (#952).
    const portraitPhoto = isPortrait && photo ? Math.round(Math.min(portraitTarget, portraitMaxWidth, portraitInnerHeight)) : 0;
    let photoHeight = !photo || isPortrait ? 0
        : isCompactBleed
            ? Math.max(0, height - bleedInset * 2)
            : Math.max(0, Math.min(geneoPersonCardPhotoBaseSize(settings) + (detail === 'thumbnail' ? thumbBoost : 0),
                height - pad * 2, Math.max(0, width - 145)));
    let photoSize = !photo || isPortrait ? 0
        : isCompactBleed
            ? Math.round(Math.min(photoHeight * 0.85, Math.max(88, width * 0.36), Math.max(0, width - 145)))
            : photoHeight;
    const right = settings.photoAlignment === 'right';
    const left = isPortrait ? x + pad
        : isCompactBleed
            ? (photo && !right ? x + bleedInset + photoSize + pad : x + pad)
            : x + pad + (photo && !right ? photoSize + contentGap : 0);
    const available = isPortrait ? Math.max(1, width - pad * 2)
        : isCompactBleed
            ? Math.max(1, width - (photo ? bleedInset + photoSize : 0) - pad * 2)
            : Math.max(1, width - pad * 2 - (photo ? photoSize + contentGap : 0));
    // A label card shows the duplicate pill beside its name.
    const badgeReserve = info.occurrence && detail === 'label' ? info.occurrence.width + 8 : 0;
    const textLeft = overview ? x + pad : left;
    const textWidth = Math.max(1, (overview ? width - pad * 2 : available) - badgeReserve);
    const align = overview ? 'center' : (settings.style === 'details' ? settings.nameAlignment : settings.alignment) || info.align;
    const secondary = typeof geneoPersonSecondaryInk === 'function'
        ? geneoPersonSecondaryInk(paint, diagram, true) : info.textColor;
    const dateLines = dated && settings.fields.dates
        ? scenePersonCardDates(person.birth, person.death, person.livingStatus, state.language, !full || settings.dateFormat === 'years', person.gender) : [];
    const measure = (size, weight) => value => geneoChartMeasureText(value, size, weight);
    const lineHeight = detail === 'label' ? 1.45 : 1.3;
    const budget = isPortrait
        ? Math.max(0, portraitInnerHeight - (photo ? portraitPhoto + contentGap : 0))
        : Math.max(0, height - 4);
    // A level's name size grows as the canvas zooms out; one line of it never
    // grows past the card's height, so the name stays inside the card (#961).
    nameSize = Math.min(nameSize, Math.max(1, Math.floor(budget / lineHeight)));
    const center = y + height / 2;
    const rows = [];
    const add = (text, size, weight, color, role, gap = 0) =>
    {
        if (text) rows.push({ text, size, weight, color, role, gap, height: size * lineHeight });
    };
    const dateMeasure = measure(dateSize, 450);
    const nameMeasure = measure(nameSize, metrics.weight);
    const maidenSize = full ? dateSize : Math.round(nameSize * 0.9);
    const maidenMeasure = measure(maidenSize, 500);
    let dates = dateLines.length === 2 && dateMeasure(dateLines.join(' ')) <= textWidth
        ? [dateLines.join(' ')] : dateLines;
    const dateHeight = () => dates.length ? dates.length * dateSize * 1.3 + dates.length - 1 + 6 : 0;
    let nameLimit = isPortrait
        ? (detail === 'marker' ? 0 : detail === 'label' && metrics.labelInitials ? 1 : 2)
        : (detail === 'label' ? (metrics.labelInitials ? 1 : 2) : 6);
    // A portrait name that needs more lines ends its last one with an ellipsis.
    const nameLines = (lineWidth, limit) =>
    {
        const lines = scenePersonCardNameLines(nameText, lineWidth, limit, nameMeasure);
        if (!isPortrait || !lines.length) return lines;
        const words = String(nameText || '').trim().split(/\s+/u).filter(Boolean);
        const shown = lines.join(' ').split(/\s+/u).filter(Boolean).length;
        if (shown >= words.length || lines.at(-1).endsWith('…')) return lines;
        const last = lines.length - 1;
        const lastWidth = typeof lineWidth === 'function' ? lineWidth(last) : lineWidth;
        const glyphs = Array.from([lines[last], ...words.slice(shown)].join(' '));
        while (glyphs.length && nameMeasure(glyphs.join('').trimEnd() + '…') > lastWidth) glyphs.pop();
        lines[last] = glyphs.join('').trimEnd() + '…';
        return lines;
    };
    let maidenRows = dated && maiden ? scenePersonCardNameLines(maiden, textWidth, 1, maidenMeasure) : [];
    const inlineGap = Math.max(6, Math.round(nameSize * 0.32));
    const prelimNameLimit = Math.min(nameLimit, Math.max(1, Math.floor(Math.max(0, budget - dateHeight()) / (nameSize * lineHeight))));
    const prelimNameLines = detail !== 'marker' ? nameLines(textWidth, prelimNameLimit) : [];
    const maidenFitsFull = maidenRows.length === 1 && maidenRows[0] === maiden;
    const canInlineMaiden = maidenFitsFull && prelimNameLines.length > 0
        && nameMeasure(prelimNameLines.at(-1)) + inlineGap + maidenMeasure(maidenRows[0]) <= textWidth;
    if (!full && !canInlineMaiden) maidenRows = [];
    const maidenExtraHeight = canInlineMaiden ? 0 : maidenRows.length * maidenSize * 1.3;
    if (nameSize * lineHeight + dateHeight() + maidenExtraHeight > budget) maidenRows = [];
    if (dates.length === 2 && nameSize * lineHeight + dateHeight() > budget) dates = [dates.join(' ')];
    if (nameSize * lineHeight + dateHeight() > budget) dates = [];
    const textBudget = Math.max(0, budget - dateHeight() - (canInlineMaiden ? 0 : maidenRows.length * maidenSize * 1.3));
    nameLimit = Math.min(nameLimit, Math.max(1, Math.floor(textBudget / (nameSize * lineHeight))));
    if (detail !== 'marker')
    {
        const finalNameLines = nameLines(textWidth, nameLimit);
        for (const text of finalNameLines)
            add(text, nameSize, metrics.weight, info.textColor, 'name');
        const inlineNow = maidenFitsFull && maidenRows.length === 1 && finalNameLines.length > 0
            && nameMeasure(finalNameLines.at(-1)) + inlineGap + maidenMeasure(maidenRows[0]) <= textWidth;
        for (const text of maidenRows)
        {
            if (inlineNow)
            {
                rows.push({
                    text, size: maidenSize, weight: 500, color: secondary, role: 'maiden',
                    gap: 0, height: maidenSize * lineHeight, inlineWithPrev: true,
                    prevWidth: nameMeasure(finalNameLines.at(-1)), selfWidth: maidenMeasure(text)
                });
            }
            else if (full) add(text, maidenSize, 500, secondary, 'maiden');
        }
        for (const [index, date] of dates.entries())
            add(scenePersonCardEllipsize(date, textWidth, dateMeasure), dateSize, 450, secondary, 'date', index ? 1 : 6);
    }
    const rowsBlockHeight = items => items.reduce((sum, row) => sum + (row.inlineWithPrev ? 0 : row.height + row.gap), 0);
    let portraitAvatarY = y + pad;
    let portraitFixedTextTop = null;
    if (isPortrait)
    {
        const idleTextHeight = rowsBlockHeight(rows);
        photoSize = photoHeight = portraitPhoto;
        const combinedHeight = photoSize + (photoSize > 0 && idleTextHeight > 0 ? contentGap : 0) + idleTextHeight;
        if (photoSize > 0)
        {
            const sideMargin = Math.max(0, (width - photoSize) / 2);
            const preferredTop = Math.max(pad, Math.round(sideMargin * 0.55));
            const maxGroupTop = Math.max(pad, height - pad - combinedHeight);
            const groupTop = y + Math.min(preferredTop, maxGroupTop);
            portraitAvatarY = groupTop;
            const textAreaTop = groupTop + photoSize + contentGap;
            const textAreaBottom = y + height - pad;
            const textAreaHeight = Math.max(idleTextHeight, textAreaBottom - textAreaTop);
            portraitFixedTextTop = textAreaTop + Math.max(0, (textAreaHeight - idleTextHeight) * 0.22);
        }
        else
        {
            portraitAvatarY = y + pad;
            portraitFixedTextTop = null;
        }
    }
    const anchorX = (laneLeft, laneWidth) =>
        laneLeft + (align === 'center' ? laneWidth / 2 : align === 'right' ? laneWidth : 0);
    const positionRows = (items, fixedTop = null) =>
    {
        const blockHeight = rowsBlockHeight(items);
        let top = fixedTop !== null ? fixedTop : Math.max(y + (isPortrait ? pad : 2), center - blockHeight / 2);
        const positioned = [];
        for (const row of items)
        {
            if (row.inlineWithPrev && positioned.length)
            {
                const prev = positioned.at(-1);
                const prevW = row.prevWidth ?? nameMeasure(prev.text);
                const selfW = row.selfWidth ?? maidenMeasure(row.text);
                const baselineShift = (prev.size - row.size) * 0.08;
                if (align === 'center')
                {
                    const startX = textLeft + Math.max(0, (textWidth - (prevW + inlineGap + selfW)) / 2);
                    prev.x = startX;
                    prev.align = 'left';
                    prev.available = Math.max(prevW, textWidth - selfW - inlineGap);
                    positioned.push({
                        ...row, lane: Math.max(selfW, textWidth - prevW - inlineGap),
                        x: startX + prevW + inlineGap,
                        y: prev.y + baselineShift, align: 'left',
                        available: Math.max(selfW, textWidth - prevW - inlineGap),
                        pairAlign: 'center', laneLeft: textLeft, laneWidth: textWidth
                    });
                }
                else if (align === 'right')
                {
                    prev.x = textLeft + textWidth - selfW - inlineGap;
                    prev.align = 'right';
                    prev.available = Math.max(1, textWidth - selfW - inlineGap);
                    positioned.push({
                        ...row, lane: selfW, x: textLeft + textWidth,
                        y: prev.y + baselineShift, align: 'right', available: selfW
                    });
                }
                else
                {
                    positioned.push({
                        ...row, lane: Math.max(1, textWidth - prevW - inlineGap),
                        x: textLeft + prevW + inlineGap, y: prev.y + baselineShift,
                        align: 'left', available: Math.max(1, textWidth - prevW - inlineGap)
                    });
                }
                continue;
            }
            top += row.gap;
            const rowY = top + row.height / 2;
            top += row.height;
            positioned.push({ ...row, lane: textWidth, x: anchorX(textLeft, textWidth), y: rowY, align, available: textWidth });
        }
        return positioned;
    };
    let chartRows = positionRows(rows, portraitFixedTextTop);
    const cornerBadge = !overview && info.occurrence;
    if ((metrics.actionsVisible || cornerBadge) && chartRows.length)
    {
        // Only rows that intersect the vertical action area, or the duplicate
        // pill in the top corner, lose horizontal space. The other lines
        // retain their original width and alignment.
        const actionsOnLeft = !isPortrait && right && photoSize > 0;
        const actionSpan = 2 * metrics.actions + 12;
        const actionTop = metrics.actionsVisible ? y + height - metrics.actions - 6 - 2 : Infinity;
        const actionEdge = actionsOnLeft ? x + actionSpan + 2 : x + width - actionSpan - 2;
        const laneFor = row =>
        {
            let laneLeft = textLeft, laneRight = textLeft + textWidth;
            if (row.y + row.height / 2 > actionTop)
            {
                if (actionsOnLeft) laneLeft = Math.max(textLeft, actionEdge);
                else laneRight = Math.min(laneRight, actionEdge);
            }
            if (cornerBadge && row.y - row.height / 2 < cornerBadge.y + cornerBadge.height
                && row.y + row.height / 2 > cornerBadge.y)
                laneRight = Math.min(laneRight, cornerBadge.x - 6);
            return { left: laneLeft, width: Math.max(1, laneRight - laneLeft) };
        };
        // Preserve the original anchor even within the action area if the ink
        // already fits there. The available width also bounds Pixi's atlas fit.
        const fitRow = row =>
        {
            const lane = laneFor(row);
            if (lane.left === textLeft && lane.width === textWidth) return row;
            const end = lane.left + lane.width;
            const rowAlign = row.align || align;
            const anchoredWidth = row.x < lane.left || row.x > end ? 0
                : rowAlign === 'center' ? 2 * Math.min(row.x - lane.left, end - row.x)
                    : rowAlign === 'right' ? row.x - lane.left : end - row.x;
            const rowMeasure = measure(row.size, row.weight);
            if (rowMeasure(row.text) <= anchoredWidth)
                return { ...row, available: anchoredWidth, lane: anchoredWidth };
            return { ...row, x: anchorX(lane.left, lane.width), available: lane.width, lane: lane.width,
                text: scenePersonCardEllipsize(row.text, lane.width, rowMeasure) };
        };
        // Wrapping may add a name line, which changes the centered rows' y
        // coordinates. Try the bounded stage line counts against their actual
        // row lanes, preferring the candidate that preserves the most text.
        const nameRows = rows.filter(row => row.role === 'name');
        const otherRows = rows.filter(row => row.role !== 'name');
        const fitted = chartRows.map(fitRow);
        const changed = fitted.some((row, index) => row.text !== chartRows[index].text || row.x !== chartRows[index].x);
        if (changed && nameRows.length)
        {
            let best = fitted;
            const score = items => items.filter(row => row.role === 'name')
                .reduce((sum, row) => sum + Array.from(row.text.replace(/…/gu, '')).length, 0);
            for (let count = nameRows.length; count <= nameLimit; count++)
            {
                const template = Array.from({ length: count }, () => ({ ...nameRows[0] }));
                const slots = positionRows([...template, ...otherRows], portraitFixedTextTop);
                if (isPortrait && portraitFixedTextTop !== null && portraitFixedTextTop + rowsBlockHeight(slots) > y + height - 2) continue;
                const lines = nameLines(index => laneFor(slots[index]).width, count);
                if (lines.length !== count) continue;
                const candidate = positionRows([...lines.map((text, index) => ({ ...template[index], text })), ...otherRows], portraitFixedTextTop)
                    .map(fitRow);
                if (score(candidate) > score(best)) best = candidate;
            }
            chartRows = best;
        }
        else chartRows = fitted;
    }
    const avatarX = isPortrait
        ? x + (width - photoSize) / 2
        : isCompactBleed
            ? (right ? x + width - bleedInset - photoSize : x + bleedInset)
            : (right ? x + width - pad - photoSize : x + pad);
    const avatarY = isPortrait ? portraitAvatarY : isCompactBleed ? y + bleedInset : center - photoSize / 2;
    const cardRadius = Math.max(0, (typeof geneoNodeCornerRadius === 'function' ? geneoNodeCornerRadius(node) : 8) - bleedInset);
    const avatarCorners = isCompactBleed
        ? (right ? [0, cardRadius, cardRadius, 0] : [cardRadius, 0, 0, cardRadius])
        : null;
    const avatarMinDim = Math.min(photoSize, photoHeight);
    return { ...info, chart: true, chartStage: detail, chartKey: metrics.key, chartRows,
        showPhoto: photoSize > 0 && photoHeight > 0, avatarX, avatarY, avatarSize: photoSize,
        avatarHeight: photoHeight, height: photoHeight, avatarCorners,
        avatarRadius: isCompactBleed ? 0 : Math.min(7, photoSize / 2),
        initials: metrics.singleInitial ? Array.from(pair)[0] : pair,
        initialsFont: '700 ' + Math.min(metrics.initials, avatarMinDim * .65) + 'px Inter, system-ui, sans-serif',
        initialsSize: Math.min(metrics.initials, avatarMinDim * .65), initialsWeight: 700,
        nameText, nameFont: metrics.weight + ' ' + nameSize + 'px Inter, system-ui, sans-serif',
        // The whole name, offered on hover when the card shows less of it.
        nameTruncated: chartRows.filter(row => row.role === 'name').map(row => row.text).join(' ') !== info.nameText,
        fullName: info.nameText,
        nameX: chartRows[0]?.x ?? x + width / 2, nameY: chartRows[0]?.y ?? center,
        available: chartRows[0]?.available ?? textWidth, align, weight: metrics.weight, detailsFontSize: dateSize
    };
}

// How many cards each board person has, for the duplicate label.
const geneoPersonOccurrenceCache = new WeakMap();
function geneoPersonOccurrenceCounts(diagram)
{
    const nodes = diagram?.nodes || [];
    const stamp = nodes.length + '|' + (nodes.at(-1)?.id || '');
    const cached = geneoPersonOccurrenceCache.get(nodes);
    if (cached?.stamp === stamp) return cached.counts;
    const counts = new Map();
    for (const node of nodes)
        if (node.type === 'person' && node.personId) counts.set(node.personId, (counts.get(node.personId) || 0) + 1);
    geneoPersonOccurrenceCache.set(nodes, { stamp, counts });
    return counts;
}

// A person with several cards on the board shows how many in the top corner
// of each, like the Tree's repeated-person badge.
// The duplicate-card count pill grows with the semantic level as in the
// Family Tree, so it stays readable when the board is zoomed out: it sits in
// the top corner of a detailed card, beside the name of a label card and in
// the middle of a marker.
function geneoPersonOccurrenceBadge(node, paint, diagram, linkIndicator, detail = 'full', metrics = null)
{
    const count = geneoPersonOccurrenceCounts(diagram).get(node.personId) || 0;
    if (count < 2) return null;
    const text = '×' + count;
    const overview = detail === 'label' || detail === 'marker';
    const height = detail === 'marker' ? Math.max(8, Math.round(Math.min(node.height * .6, node.width * .3)))
        : detail === 'label' ? Math.round((metrics?.name || 33) * 1.15)
            : { short: 24, compact: 36, identity: 44, thumbnail: 56 }[detail] || 16;
    const size = Math.max(1, Math.round(height * (overview ? .6 : height > 16 ? .44 : .625)));
    const width = Math.max(height, Math.ceil(geneoChartMeasureText(text, size, 600)) + Math.round(height * .6));
    const { fill, line, ink } = geneoPersonAvatarPaint(paint, diagram);
    const badge = { count, text, size, width, height, fill, line, ink };
    if (detail === 'marker') return { ...badge, x: node.x + (node.width - width) / 2, y: node.y + (node.height - height) / 2 };
    if (detail === 'label') return { ...badge, x: node.x + node.width - 14 - width, y: node.y + (node.height - height) / 2 };
    const inset = Math.max(6, Math.round(height * .2));
    return { ...badge, x: node.x + node.width - inset - (linkIndicator ? 14 : 0) - width, y: node.y + inset };
}

function geneoFallbackPersonDescriptor(node, person, paint, diagram, chartMetrics = null, detail = 'full', linkStatus = null)
{
    const settings = geneoPersonCardEffectiveSettings(node, diagram, person);
    const { x, y, width, height } = node;
    let left = x + 15, top = y + 15, available = Math.max(1, width - 30);
    let nameX = left, nameY = top;
    let align = settings.nameAlignment || settings.alignment || 'left';
    let showPhoto = false, avatarX = 0, avatarY = 0, avatarSize = 0, avatarRadius = 0, avatarFill = '', avatarLine = '', avatarInk = '', initials = '', initialsFont = '';
    if (settings.fields.photo)
    {
        showPhoto = true;
        const target = geneoPersonCardPhotoBaseSize(settings);
        avatarSize = Math.max(0, settings.style === 'portrait'
            ? Math.min(target, width - 28, height * .44)
            : settings.style === 'chart'
                ? Math.min(target, height - 26, Math.max(60, width - 145))
                : Math.min(target, width - 110, height - 30));
        avatarX = settings.style === 'portrait' ? x + (width - avatarSize) / 2
            : settings.photoAlignment === 'right' ? x + width - 15 - avatarSize : x + 15;
        avatarY = settings.style === 'chart' ? y + (height - avatarSize) / 2 : y + 15;
        avatarRadius = Math.min(7, avatarSize / 2);
        const avatarPaint = geneoPersonAvatarPaint(paint, diagram);
        avatarFill = avatarPaint.fill;
        avatarLine = avatarPaint.line;
        avatarInk = avatarPaint.ink;
        initials = geneoPersonInitials(person);
        initialsFont = `600 ${Math.max(1, avatarSize * .36)}px system-ui`;
        if (settings.style === 'portrait')
        {
            nameY = avatarY + avatarSize + 8;
            align = 'center';
        }
        else
        {
            available = Math.max(1, width - avatarSize - 45);
            if (settings.photoAlignment !== 'right') left += avatarSize + 15;
            nameX = left;
            nameY = settings.style === 'chart' ? y + height / 2 : avatarY + avatarSize / 2;
        }
    }
    else if (settings.style === 'compact')
    {
        align = 'center';
        nameY = y + height / 2;
    }
    const isChartLayout = typeof geneoIsChartLayoutStyle === 'function'
        ? geneoIsChartLayoutStyle(settings.style)
        : ['chart', 'compact', 'portrait', 'details'].includes(settings.style);
    if (align === 'center') nameX = left + available / 2;
    else if (align === 'right') nameX = left + available;
    const info = {
        chart: isChartLayout,
        occurrence: geneoPersonOccurrenceBadge(node, paint, diagram, Boolean(linkStatus), detail || 'full',
            chartMetrics || (detail === 'label' ? sceneChartCardMetrics(width, height, detail) : null)),
        showPhoto, avatarX, avatarY, avatarSize, avatarRadius, avatarFill, avatarLine, avatarInk, initials, initialsFont,
        align, nameX, nameY, available,
        textColor: geneoPaintCssColor(paint.text),
        nameFont: `600 ${settings.nameFontSize}px Inter, system-ui, sans-serif`,
        weight: 600, initialsWeight: 600,
        detailsFontSize: settings.detailsFontSize,
        nameText: geneoPersonCardDisplayName(person, settings.nameFormat),
        semanticYears: settings.fields.dates ? [
            geneoPersonCardVitalDateLabel(person.birth, 'years'),
            person.livingStatus === 'Deceased' ? geneoPersonCardVitalDateLabel(person.death, 'years') : ''
        ].filter(Boolean).join(' – ') : ''
    };
    return info.chart ? geneoChartCardDescriptor(node, person, paint, diagram, settings, info,
        chartMetrics || sceneChartCardMetrics(width, height, detail || 'full')) : info;
}

function geneoPersonDetailLines(node, diagram, person, detail)
{
    const model = geneoPersonCardViewModel(node, diagram, person);
    const full = detail === 'full';
    const eventLine = (event, label) =>
    {
        const value = [event?.date, full ? event?.place : ''].filter(Boolean).join(' · ');
        return value ? label + ' ' + value : '';
    };
    const lines = [
        full && model.maidenName ? '(' + model.maidenName + ')' : '',
        model.structuredLife ? eventLine(model.birthEvent, geneoText('card.bornShort'))
            : (model.settings.style === 'portrait' ? model.portraitLifeSpan : model.lifeSpan),
        model.structuredLife ? eventLine(model.deathEvent, geneoText('card.diedShort')) : '',
        full ? model.displayStatusLabel : ''
    ];
    return lines.filter(Boolean);
}

function geneoCardPaintDescriptor(node, person, diagram, preview = false, detail = null, chartMetrics = null)
{
    const presentation = preview && typeof geneoPaintPresentationFor === 'function'
        ? geneoPaintPresentationFor(diagram) : null;
    const originalNode = node;
    node = presentation?.nodes.get(node.id) || node;
    diagram = presentation?.diagram || diagram;
    const paint = geneoResolveVisibleNodeAppearance(node, diagram, person ?? null);
    const { width, height } = node;
    const isDrawing = node.type === 'drawing';
    const linkStatus = geneoNodeLinkStatus(node, diagram, person);
    const personInfo = node.type === 'person' && person
        ? geneoFallbackPersonDescriptor(node, person, paint, diagram, chartMetrics, detail, linkStatus) : null;
    if (personInfo && !personInfo.chart && (detail === 'short' || detail === 'full'))
        personInfo.detailLines = geneoPersonDetailLines(node, diagram, person, detail);
    const place = node.type === 'place' ? resolveGeneographPlace(node) : null;
    return {
        node: originalNode, person,
        fillColor: geneoPaintCssColor(paint.fill),
        strokeColor: geneoPaintCssColor(paint.stroke),
        strokeEnabled: Boolean(paint.stroke?.enabled),
        strokeWidth: paint.strokeWidth || 1,
        dash: geneoStrokeDash(paint.strokePattern, paint.strokeWidth || 1),
        shadowEnabled: typeof geneoEffectiveNodeShadow === 'function'
            ? Boolean(geneoEffectiveNodeShadow(node, diagram, paint.fill))
            : false,
        radius: isDrawing ? 0 : Math.max(0, Math.min(width / 2, height / 2, geneoNodeCornerRadius(node, diagram, person ?? null) || 0)),
        shape: node.type === 'shape' ? normalizeGeneographShapeKind(node.shapeKind) : 'rectangle',
        drawingPoints: isDrawing ? geneoDrawingWorldPoints(node) : null,
        textColor: geneoPaintCssColor(paint.text),
        placeName: place?.displayName || null,
        placeLayout: place ? geneoPlaceCardLayout(node, place.displayName) : null,
        fontSize: node.appearance?.fontSize,
        imageDetail: node.type === 'image' ? detail : null,
        imageOpacity: node.type === 'image' ? geneoNumber(node.appearance?.imageOpacity, 100, 0, 100) / 100 : null,
        titleLine: node.type === 'panel' ? geneoBoardSampleText('nodes', node, 'title', String(node.title ?? '').trim())
            : !isDrawing && node.type !== 'shape' && node.type !== 'person' ? geneoNodeTitle(node).split('\n')[0] : '',
        textContent: (node.type === 'text' || node.type === 'sticky') ? geneoNodeDisplayText(node) : '',
        textDetail: (node.type === 'text' || node.type === 'sticky') ? detail : null,
        emptyTextPlaceholder: (node.type === 'text' || node.type === 'sticky')
            ? geneoText('scene.doubleClickToEdit')
            : '',
        imageUnavailableLabel: node.type === 'image'
            ? geneoText('scene.imageUnavailable')
            : '',
        // Independent of semantic text and portrait content, so it stays at every zoom level.
        linkStatus,
        personInfo
    };
}

function geneoTraceCardShape(context, { x, y, width, height }, { shape, radius })
{
    if (shape === 'ellipse') context.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    else if (shape === 'diamond' || shape === 'triangle' || shape === 'hexagon')
    {
        const vertices = shape === 'diamond' ? [[.5, 0], [1, .5], [.5, 1], [0, .5]]
            : shape === 'triangle' ? [[.5, 0], [1, 1], [0, 1]]
                : [[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]];
        vertices.forEach(([px, py], index) => context[index ? 'lineTo' : 'moveTo'](x + width * px, y + height * py));
        context.closePath();
    }
    else context.roundRect(x, y, width, height, radius);
}

function geneoDrawFallbackCard(context, node, zoom, tier, selected, selectionColor, person, diagram, descriptor = null, paintState = null)
{
    const info = descriptor || geneoCardPaintDescriptor(node, person, diagram);
    const { x, y, width, height } = node;
    context.fillStyle = info.fillColor;
    context.strokeStyle = info.strokeColor;
    context.lineWidth = Math.max(.5 / zoom, info.strokeWidth);
    context.setLineDash(info.dash);
    context.beginPath();
    if (node.type === 'drawing')
    {
        const [first, ...rest] = info.drawingPoints || [];
        if (!first) return;
        context.moveTo(first.x, first.y);
        for (let index = 0; index < rest.length - 1; index++)
        {
            const point = rest[index], next = rest[index + 1];
            context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
        }
        if (rest.length) context.lineTo(rest.at(-1).x, rest.at(-1).y);
        if (selected)
        {
            const color = context.strokeStyle;
            const widthPx = context.lineWidth;
            const dash = context.getLineDash();
            context.strokeStyle = selectionColor;
            context.lineWidth = widthPx + 4 / zoom;
            context.setLineDash([]);
            context.stroke();
            context.strokeStyle = color;
            context.lineWidth = widthPx;
            context.setLineDash(dash);
        }
        context.stroke();
        return;
    }
    geneoTraceCardShape(context, node, info);
    context.fill();
    context.lineCap = info.dash.length ? 'round' : 'butt';
    if (info.strokeEnabled) context.stroke();
    context.lineCap = 'butt';
    if (selected)
    {
        if (node.type === 'shape')
        {
            context.beginPath();
            context.rect(x, y, width, height);
        }
        context.strokeStyle = selectionColor;
        context.lineWidth = 2 / zoom;
        context.setLineDash([]);
        context.stroke();
    }
    if (node.type === 'shape') return;
    if (node.type === 'person' && info.personInfo)
    {
        geneoDrawFallbackPerson(context, node, person, null, diagram, { person: info.personInfo }, paintState);
        return;
    }
    if (width * zoom < 42 || height * zoom < 20) return;
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.fillStyle = info.textColor;
    const titleFont = `650 ${tier === 'full' ? 13 : 16}px system-ui`;
    if (!paintState || paintState.lastFont !== titleFont)
    {
        context.font = titleFont;
        if (paintState) paintState.lastFont = titleFont;
    }
    context.textBaseline = 'top';
    context.fillText(info.titleLine, x + 8, y + 6, Math.max(1, width - 16));
    context.restore();
}

function geneoObjectCanvasRuns(scene, visible, pinned, nativeOnly = new Set())
{
    const entries = visible.map(entry => ({ ...entry, z: geneoObjectPaintOrder(entry.node) }));
    const visibleKeys = new Set(entries.map(entry => entry.key));
    const included = new Set(entries.map(entry => entry.key));
    for (const key of pinned)
    {
        if (included.has(key)) continue;
        const node = scene.nodeById?.get(key);
        if (node) entries.push({ key, node, z: geneoObjectPaintOrder(node) });
    }
    entries.sort((a, b) => a.z - b.z || scene.cardOrder.get(a.key) - scene.cardOrder.get(b.key));
    const runs = [];
    let run = null;
    for (const entry of entries)
    {
        if (nativeOnly.has(entry.key))
        {
            if (run) run.before = scene.cards.get(entry.key) || null;
            run = null;
            continue;
        }
        if (!visibleKeys.has(entry.key)) continue;
        if (!run || (run.z < 15) !== (entry.z < 15))
        {
            run = { z: entry.z, entries: [], before: null };
            runs.push(run);
        }
        run.entries.push(entry);
        if (pinned.has(entry.key))
            run.interactive = Math.max(run.interactive || 0, entry.key === state.selectedGeneoNodeId ? 2 : 1);
    }
    return runs;
}

function geneoCanvasObjectDimmed(node, person, highlight)
{
    if (!highlight || highlight === 'none' || highlight === node.type) return false;
    if (node.type === 'person' && (highlight === 'linked' || highlight === 'unlinked'))
    {
        const linked = person?.treePersonId ? getPerson(person.treePersonId) : null;
        const valid = Boolean(linked && !linked.deleted && linked.projectId === currentProjectId());
        return highlight === 'linked' ? !valid : valid;
    }
    if (highlight === 'note') return !(node.type === 'sticky' && node.noteRef?.scope === 'project');
    return true;
}

function geneoPresentObjectCanvases(scene, camera, visible, pinned, nativeOnly = new Set())
{
    const runs = geneoObjectCanvasRuns(scene, visible, pinned, nativeOnly);
    const paintCacheKey = [scene.board?.modifiedAt || '',
        typeof state !== 'undefined' ? state.theme || '' : ''].join('|');
    if (scene.cardPaintKey !== paintCacheKey)
    {
        scene.cardPaintKey = paintCacheKey;
        scene.cardPaintCache = new Map();
    }
    let ready = false;
    if (typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.ensureReady(scene))
    {
        const ok = GeneoPixiRenderer.presentCards(scene, camera, runs);
        ready = ok && runs.length > 0;
        scene.canvasUnavailable = false;
        scene.canvasCards = ready
            ? new Set(runs.flatMap(run => run.entries.map(entry => entry.key)))
            : new Set();
    }
    else
    {
        scene.canvasUnavailable = runs.length > 0;
        scene.canvasCards = new Set();
    }
    scene.lastCardRuns = runs;
    // Kept page cards show their own socket buttons, so the renderer skips their sockets.
    scene.pinnedCards = pinned;
    let prematureHideBlocked = 0;
    for (const [key, card] of scene.cards)
    {
        const isCanvas = scene.canvasCards.has(key);
        const node = scene.nodeById?.get(key);
        const hasCoverage = isCanvas && geneoImageHasPixiCoverage(scene, key, node);
        if (isCanvas && !hasCoverage && node?.type === 'image') prematureHideBlocked++;
        const asOverlay = hasCoverage && pinned.has(key);
        if (card.hasAttribute?.('data-geneo-canvas-overlay') !== asOverlay) card.toggleAttribute?.('data-geneo-canvas-overlay', asOverlay);
    }
    scene.prematureImageHideBlocked = prematureHideBlocked;
    return ready;
}

function geneoImageHasPixiCoverage(scene, key, node = scene?.nodeById?.get(key))
{
    if (!node || node.type !== 'image') return true;
    if (scene.detailByNode?.get(key) === 'marker') return true;
    if (scene.imageMediaState?.get(key)?.status === 'failed') return true;
    return Boolean(scene._pixi?.cardViews?.get(key)?.portrait?.hasReadyTexture?.());
}

function geneoSceneNodeEntry(node)
{
    const points = node.type === 'drawing' ? geneoDrawingWorldPoints(node) : [];
    const box = sceneRect(node.x, node.y, node.width, node.height);
    const drawing = points.length ? scenePathBounds(points) : box;
    return { key: node.id, node, bounds: {
        left: Math.min(box.left, drawing.left), top: Math.min(box.top, drawing.top),
        right: Math.max(box.right, drawing.right), bottom: Math.max(box.bottom, drawing.bottom)
    } };
}

function geneoSceneSegmentBounds(points, padding = 0)
{
    return points.slice(1).map((end, index) =>
    {
        const start = points[index];
        return sceneRect(Math.min(start.x, end.x) - padding, Math.min(start.y, end.y) - padding,
            Math.abs(end.x - start.x) + padding * 2, Math.abs(end.y - start.y) + padding * 2);
    });
}

function geneoSceneSameBounds(first, second)
{
    return first?.length === second.length && second.every((box, index) =>
        ['left', 'top', 'right', 'bottom'].every(key => first[index][key] === box[key]));
}

function geneoRecordSceneConnections(entries)
{
    const previous = new Map((geneoCanvasRuntime.sceneConnectionEntries || []).map(entry => [entry.key, entry]));
    for (const entry of entries)
    {
        const compatible = previous.get(entry.key);
        if (geneoSceneSameBounds(compatible?.segmentBounds, entry.segmentBounds))
            entry.segmentBounds = compatible.segmentBounds;
        const before = compatible?.stroke;
        const after = entry.stroke;
        if (!before || !after || before.path !== after.path) continue;
        if (before.color === after.color && before.width === after.width && before.dash === after.dash
            && (before.arrowStyle || 'none') === (after.arrowStyle || 'none'))
            entry.stroke = before;
        else after.canvasPath = before.canvasPath;
    }
    geneoCanvasRuntime.sceneConnectionEntries = entries;
    const currentScene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
    if (currentScene)
    {
        currentScene.lastPublishedSig = null;
        currentScene.lastEdgesPlanKey = null;
    }
    geneoRequestSceneVisibility();
}

function geneoConnectorGroupKey(group)
{
    return group.dataset.geneoConnectionGroup ?? 'bus:' + group.dataset.geneoFamilyBusGroup;
}

function geneoPatchConnectorGeometry(group, replacement, before, after)
{
    if (!before) return false;
    const coordinates = / (d|x1|x2|y1|y2|cx|cy|transform)="[^"]*"/g;
    if (before.replace(coordinates, '') !== after.replace(coordinates, '')) return false;
    const selector = 'path, line, circle, .geneo-relationship-date';
    const current = [...group.querySelectorAll(selector)];
    const next = [...replacement.querySelectorAll(selector)];
    if (current.length !== next.length || current.some((element, index) => element.tagName !== next[index].tagName))
        return false;
    for (const [index, element] of current.entries())
    {
        for (const name of ['d', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'transform'])
        {
            const value = next[index].getAttribute(name);
            if (value !== null && element.getAttribute(name) !== value) element.setAttribute(name, value);
        }
    }
    return true;
}

function geneoPatchLiveConnectorGroups(svg, entries, previous = [])
{
    const available = new Map([...svg.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]')]
        .map(group => [geneoConnectorGroupKey(group), group]));
    const previousByKey = new Map(previous.map(entry => [entry.key, entry]));
    let next = [...available.values()].at(-1)?.nextElementSibling
        ?? svg.querySelector('[data-geneo-connection-preview], [data-geneo-pencil-preview]');
    for (let index = entries.length - 1; index >= 0; index--)
    {
        const { key, markup } = entries[index];
        let group = available.get(key);
        available.delete(key);
        const before = previousByKey.get(key)?.markup;
        if (!group || before !== markup)
        {
            const container = document.createElementNS(svg.namespaceURI, 'svg');
            container.innerHTML = markup;
            const replacement = container.firstElementChild;
            if (!group || !geneoPatchConnectorGeometry(group, replacement, before, markup))
            {
                if (group)
                {
                    const focused = document.activeElement;
                    const focusIndex = [...group.querySelectorAll('[tabindex]')].indexOf(focused);
                    group.replaceWith(replacement);
                    replacement.querySelectorAll('[tabindex]')[focusIndex]?.focus({ preventScroll: true });
                }
                else svg.insertBefore(replacement, next);
                group = replacement;
                bindGeneographConnectorGroups(group);
            }
        }
        if (group.nextElementSibling !== next) svg.insertBefore(group, next);
        next = group;
    }
    for (const group of available.values()) group.remove();
}

function geneoSyncSceneConnectionIndex(scene, entries = [])
{
    const current = new Set();
    for (const entry of entries)
    {
        current.add(entry.key);
        if (!geneoSceneSameBounds(scene.edgeBounds.get(entry.key), entry.segmentBounds))
        {
            scene.edges.set(entry);
            scene.edgeBounds.set(entry.key, entry.segmentBounds);
        }
    }
    for (const key of scene.edgeBounds.keys())
    {
        if (current.has(key)) continue;
        scene.edgeBounds.delete(key);
        scene.edges.remove(key);
    }
}

function geneoInstallSceneKeyboardProxy(scene)
{
    if (!scene.wrap.prepend) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'geneo-scene-keyboard-proxy';
    button.hidden = true;
    const entries = () => [
        ...[...scene.canvasCards || []].filter(key => scene.nodeById.has(key)).map(key => ({ key, node: scene.nodeById.get(key) })),
        ...[...scene.canvasEdges || []].filter(key => scene.edgeEntries.has(key)).map(key => ({ key, edge: scene.edgeEntries.get(key) }))
    ];
    let current = null;
    const refresh = (items, offset = 0) =>
    {
        if (!items.length)
        {
            current = null;
            button.hidden = true;
            return;
        }
        button.hidden = false;
        const index = Math.max(0, items.findIndex(entry => entry.key === current?.key && Boolean(entry.node) === Boolean(current.node)));
        const entry = items[(index + offset + items.length) % items.length];
        current = entry;
        button.textContent = entry.node ? geneoNodeTitle(entry.node)
            : entry.edge.connection ? geneoConnectionLabel(entry.edge.connection) : geneoText('scene.selectFamilyConnections');
    };
    button.addEventListener('focus', () => refresh(entries()));
    button.addEventListener('keydown', event =>
    {
        if (!['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        refresh(entries(), event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1);
    });
    button.addEventListener('click', () =>
    {
        refresh(entries());
        if (!current) return;
        if (current.node)
        {
            scene.pointerCard = current.key;
            selectGeneographNode(current.key);
            scene.frame.flush();
            scene.cards.get(current.key)?.focus({ preventScroll: true });
        }
        else
        {
            scene.pointerEdge = current.key;
            scene.frame.flush();
            scene.paths.get(current.key)?.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
        }
    });
    scene.keyboardProxy = button;
    scene.refreshKeyboardProxy = () =>
    {
        if (document.activeElement === button || button.hidden !== !(scene.canvasCards?.size || scene.canvasEdges?.size))
            refresh(entries());
    };
    scene.wrap.prepend(button);
}

function geneoUpdateSceneGraphicsStatus(scene, status)
{
    const host = scene.wrap?.closest?.('[data-geneo-canvas-viewport]') || scene.wrap;
    if (!host || (!host.appendChild && !host.prepend)) return;
    const failed = Boolean(status && (!status.enabled || status.failed));
    const lost = Boolean(!failed && status?.contextLost);
    if (!failed && !lost)
    {
        scene.graphicsStatus?.remove();
        scene.graphicsStatus = null;
        return;
    }
    if (!scene.graphicsStatus)
    {
        scene.graphicsStatus = document.createElement('p');
        scene.graphicsStatus.className = 'geneo-scene-graphics-status';
        scene.graphicsStatus.setAttribute('role', 'status');
        scene.graphicsStatus.setAttribute('aria-live', 'polite');
        if (host.appendChild) host.appendChild(scene.graphicsStatus);
        else host.prepend(scene.graphicsStatus);
    }
    const message = geneoText(failed ? 'scene.graphicsUnavailable' : 'scene.graphicsInterrupted');
    if (scene.graphicsStatus.textContent !== message) scene.graphicsStatus.textContent = message;
}

function geneoMountSceneVisibility(stage, diagram)
{
    const runtime = geneoCanvasRuntime;
    const previous = runtime.sceneVisibility;
    const board = selectedGeneographBoard();
    const wrap = stage.closest('[data-geneo-canvas-wrap]');
    if (!wrap)
    {
        geneoDisposeSceneVisibility();
        return;
    }
    const sameBoard = Boolean(previous && board?.id && previous.board?.id === board.id);
    geneoDisposeSceneVisibility({ preserveBoardResources: sameBoard });
    const cardOrder = geneoPaintPositions(diagram);
    const scene = { stage, diagram, board, wrap, svg: null,
        nodes: createSceneVisibility(diagram.nodes.map(geneoSceneNodeEntry)),
        nodeById: new Map(diagram.nodes.map(node => [node.id, node])),
        personById: new Map(diagram.people.map(person => [person.id, person])),
        cardOrder, raisedLines: geneoRaisedLines(diagram, cardOrder),
        connectionOrder: new Map((diagram.connections || []).map((connection, index) => [connection.id, index])),
        edges: createSceneVisibility(), edgeBounds: new Map(),
        cards: new Map(),
        ...(sameBoard ? {
            portraitCache: previous.portraitCache,
            portraitSources: previous.portraitSources,
            portraitLeases: previous.portraitLeases
        } : {}) };
    if (sameBoard && previous.portraitLeases)
    {
        for (const lease of previous.portraitLeases.values())
        {
            lease.ownerScene = scene;
            if (lease.ownerKey) lease.ownerNode = scene.nodeById.get(lease.ownerKey) || lease.ownerNode;
        }
    }
    runtime.sceneVisibility = scene;
    geneoInstallSceneKeyboardProxy(scene);
    scene.frame = createSceneFrame(arg =>
    {
        if (geneoCanvasRuntime === runtime && runtime.sceneVisibility === scene && stage.isConnected
            && selectedGeneographDiagram() === scene.diagram)
            geneoPresentSceneVisibility(scene, arg);
    });
    scene.request = () => scene.frame.request();
    wrap.addEventListener('scroll', scene.request, { passive: true });
    scene.canvasInput = event =>
    {
        // Keep native action events out of the Pixi object hit-testing path.
        if (event.target.closest?.('[data-geneo-edit-person-node], [data-geneo-add-relative], [data-geneo-avatar-person]')) return;
        if (!geneoHandleCanvasEdgeInput(scene, event)) geneoHandleCanvasCardInput(scene, event);
    };
    for (const type of ['pointerdown', 'click', 'dblclick', 'contextmenu'])
        wrap.addEventListener(type, scene.canvasInput, true);
    scene.edgeHover = event => geneoHoverCanvasEdge(scene, event.type === 'pointermove' ? event : null);
    for (const type of ['pointermove', 'pointerleave']) wrap.addEventListener(type, scene.edgeHover, { passive: true });
    // Only already-mounted selected cards need hover-driven text reflow.
    // Passive Pixi cards acquire an overlay on hover only at a socket with the Connect tool.
    scene.cardActionPointer = event =>
    {
        const card = event.target.closest?.('article[data-geneo-node]');
        const style = card?.dataset?.geneoPersonCardStyle;
        const isChartLayout = typeof geneoIsChartLayoutStyle === 'function'
            ? geneoIsChartLayoutStyle(style) : ['chart', 'compact', 'portrait', 'details'].includes(style);
        if (!card || !isChartLayout
            || !geneoSelectedNodeIdSet().has(card.dataset.geneoNode)
            || event.relatedTarget?.closest?.('article[data-geneo-node]') === card) return;
        scene.frame.request();
    };
    stage.addEventListener('pointerover', scene.cardActionPointer);
    stage.addEventListener('pointerout', scene.cardActionPointer);
    stage.addEventListener('focusin', scene.request);
    stage.addEventListener('focusout', scene.request);
    if (typeof ResizeObserver === 'function')
    {
        scene.observer = new ResizeObserver(scene.request);
        scene.observer.observe(wrap);
    }
    scene.frame.flush();
}

function geneoDisposeSceneVisibility(options = null)
{
    const scene = geneoCanvasRuntime.sceneVisibility;
    if (!scene) return;
    const preserveBoardResources = Boolean(options?.preserveBoardResources);
    scene.disposed = true;
    if (typeof cancelGeneographMarquee === 'function') cancelGeneographMarquee();
    if (typeof GeneoPixiRenderer !== 'undefined')
        GeneoPixiRenderer.dispose(scene, preserveBoardResources ? { preserveMedia: true } : null);
    if (!preserveBoardResources)
    {
        for (const lease of scene.portraitLeases?.values() || [])
        {
            lease.token = null;
            lease.pending?.();
            lease.current?.();
        }
        scene.portraitLeases?.clear();
        scene.portraitCache?.dispose();
    }
    scene.lastPublishedSig = null;
    scene.lastCardsPlanKey = null;
    scene.lastEdgesPlanKey = null;
    geneoCanvasRuntime.sceneVisibility = null;
    scene.frame.cancel();
    scene.keyboardProxy?.remove();
    scene.graphicsStatus?.remove();
    scene.observer?.disconnect();
    scene.wrap.removeEventListener('scroll', scene.request);
    for (const type of ['pointerdown', 'click', 'dblclick', 'contextmenu'])
        scene.wrap.removeEventListener(type, scene.canvasInput, true);
    for (const type of ['pointermove', 'pointerleave']) scene.wrap.removeEventListener(type, scene.edgeHover);
    scene.stage.removeEventListener('pointerover', scene.cardActionPointer);
    scene.stage.removeEventListener('pointerout', scene.cardActionPointer);
    scene.stage.removeEventListener('focusin', scene.request);
    scene.stage.removeEventListener('focusout', scene.request);
}

function geneoSceneCurrent()
{
    const scene = geneoCanvasRuntime.sceneVisibility;
    return scene?.stage.isConnected && scene.diagram === selectedGeneographDiagram() ? scene : null;
}

function geneoRequestSceneVisibility()
{
    geneoSceneCurrent()?.frame.request();
}

function geneoRefreshSceneSelection()
{
    const scene = geneoSceneCurrent();
    if (!scene) return;
    if (scene.canvasEdges?.size || scene.canvasCards?.size)
    {
        scene.selectionOnly = true;
        scene.frame.flush();
    }
    else scene.frame.request();
}

function geneoSceneNodeCandidates(rect)
{
    const scene = geneoSceneCurrent();
    return scene ? scene.nodes.query(rect).map(entry => entry.node) : selectedGeneographDiagram().nodes;
}

function geneoSceneConnectionCandidates(rect)
{
    const scene = geneoSceneCurrent();
    if (!scene) return null;
    geneoSyncConnectorPresentation(scene);
    const ids = new Set();
    for (const entry of scene.edges.query(rect))
    {
        const current = scene.edgeEntries.get(entry.key);
        if (current?.busIds) current.busIds.forEach(id => ids.add(id));
        else if (current?.connection) ids.add(current.connection.id);
    }
    return ids;
}

// `moved` nodes changed only their position: their drawn cards stay and are repositioned (#920).
function geneoUpdateSceneGeometry(nodes = [], { moved = false } = {})
{
    const scene = geneoSceneCurrent();
    if (!scene) return;
    scene.objectGeometryRevision = (scene.objectGeometryRevision || 0) + 1;
    scene.lastPublishedSig = null;
    scene.lastCardsPlanKey = null;
    scene.lastEdgesPlanKey = null;
    for (const node of nodes)
    {
        scene.nodes.set(geneoSceneNodeEntry(node));
        scene.cardPaintCache?.delete(node.id);
        if (moved) continue;
        scene.detailByNode?.delete(node.id);
        scene.chartCardMetrics?.delete(node.id);
    }
    if (typeof GeneoPixiRenderer !== 'undefined')
        GeneoPixiRenderer.markNodesDirty(scene, moved ? nodes.filter(node => node.type === 'panel') : nodes);
    scene.frame.request();
}

function geneoObjectReachedAt(node, bounds, point, rect)
{
    return node.type === 'drawing' ? geneoDrawingIntersectsRect(node, rect) : geneoPointInsideRect(point, bounds);
}

function geneoPickCanvasCard(scene, point, above, order = -Infinity)
{
    const gap = 6 / Math.max(.03, state.geneoZoom / 100);
    const rect = sceneRect(point.x - gap, point.y - gap, gap * 2, gap * 2);
    let hit = null;
    let z = above;
    for (const entry of scene.nodes.query(rect))
    {
        const { node, key, bounds } = entry;
        if (!scene.canvasCards?.has(key) && scene.pointerCard !== key) continue;
        if (!geneoObjectReachedAt(node, bounds, point, rect)) continue;
        const rank = geneoObjectPaintOrder(node);
        const candidateOrder = scene.cardOrder.get(key);
        if (rank < z || (rank === z && candidateOrder <= order)) continue;
        hit = entry;
        z = rank;
        order = candidateOrder;
    }
    return hit;
}

// Every object at this point that can be painted above a line, which is all but panels.
function geneoObjectsOverLines(scene, point)
{
    const gap = 6 / Math.max(.03, state.geneoZoom / 100);
    const rect = sceneRect(point.x - gap, point.y - gap, gap * 2, gap * 2);
    return scene.nodes.query(rect)
        .filter(({ node, bounds }) => geneoObjectPaintOrder(node) >= 15 && geneoNodeEffectiveVisible(node)
            && geneoObjectReachedAt(node, bounds, point, rect))
        .map(entry => entry.node);
}

// The cards and objects that a line, or a shared family line, runs between.
function geneoLineEndNodeIds(scene, entry)
{
    const { families, nodes } = scene.diagram;
    return new Set((entry.busIds || [entry.key]).map(id => scene.edgeEntries.get(id)?.connection)
        .flatMap(connection => connection ? [connection.source, connection.target] : [])
        .flatMap(reference =>
        {
            const partners = reference?.familyId && families.find(family => family.id === reference.familyId)?.partnerIds;
            return partners ? nodes.filter(node => node.type === 'person' && partners.includes(node.personId)).map(node => node.id)
                : reference?.nodeId || [];
        }));
}

// A line takes the pointer from the objects that it is painted over (#1090). It stops at
// the edge of the objects it joins, so a press inside those stays with them.
function geneoLineReachable(scene, entry, objects)
{
    if (!objects.length) return true;
    const position = geneoLinePosition(scene.raisedLines, entry);
    if (!objects.every(node => scene.cardOrder.get(node.id) <= position
        && state.geneoInlineEditNodeId !== node.id && geneoImageCropRuntime?.nodeId !== node.id)) return false;
    const ends = geneoLineEndNodeIds(scene, entry);
    return !objects.some(node => ends.has(node.id));
}

function geneoPickCanvasEdge(scene, point, zoom, above, objects = [])
{
    const context = scene.edgeHitContext;
    if (!context?.isPointInStroke || typeof Path2D !== 'function') return null;
    const radius = 7 / Math.max(.03, zoom);
    const rect = sceneRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
    const selected = geneoSelectedConnectionIdSet();
    const candidates = scene.edges.query(rect)
        .filter(entry => scene.canvasEdges.has(entry.key) || scene.pointerEdge === entry.key
            || objects.length && scene.paths.has(entry.key))
        .map(entry => scene.edgeEntries.get(entry.key))
        .filter(entry => !above || geneoCompareConnectorEntries(scene, entry, above, selected) > 0)
        .sort((a, b) => geneoCompareConnectorEntries(scene, b, a, selected));
    context.save();
    try
    {
        context.resetTransform();
        context.lineWidth = radius * 2;
        context.setLineDash([]);
        for (const entry of candidates)
        {
            const stroke = entry.stroke;
            if (!stroke || !geneoLineReachable(scene, entry, objects)) continue;
            if (!context.isPointInStroke(stroke.canvasPath ??= new Path2D(stroke.path), point.x, point.y))
                continue;
            const rail = entry.railPath && context.isPointInStroke(new Path2D(entry.railPath), point.x, point.y);
            return { entry, rail };
        }
        return null;
    }
    finally
    {
        context.restore();
    }
}

function geneoPlacementTarget(event)
{
    const native = event.target.closest('[data-geneo-node]');
    const node = native ? getGeneographNode(native.dataset.geneoNode) : null;
    const scene = geneoSceneCurrent();
    if (!scene?.canvasCards?.size && !scene?.canvasEdges?.size) return { node, edge: false };
    const point = geneoPointerToCanvas(event);
    const card = scene.canvasCards?.size && geneoPickCanvasCard(scene, point,
        node ? geneoObjectPaintOrder(node) : -Infinity, scene.cardOrder.get(node?.id));
    const target = card?.node || node;
    const edge = scene.canvasEdges?.size && (!target || geneoObjectPaintOrder(target) < 15)
        && Boolean(geneoPickCanvasEdge(scene, point, state.geneoZoom / 100));
    return { node: target, edge: Boolean(edge) };
}

function geneoCanvasEdgeInputActive(scene, event)
{
    return geneoSceneCurrent() === scene && Boolean(scene.canvasEdges?.size || scene.pointerEdge)
        && scene.stage.contains(event.target) && ['select', 'pan', 'connect'].includes(geneoEffectiveCanvasTool());
}

// The line that a press at this point reaches, when no native line and no object is painted above it.
function geneoCanvasEdgeAt(scene, event)
{
    const native = event.target.closest('article[data-geneo-node], .geneo-connections');
    const node = scene.nodeById.get(native?.dataset.geneoNode);
    const nativeGroup = event.target.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    const above = nativeGroup && scene.edgeEntries.get(geneoConnectorGroupKey(nativeGroup));
    const overLines = node && geneoObjectPaintOrder(node) >= 15;
    if (native && !above && !node
        || event.target.closest('[data-geneo-waypoint], [data-geneo-segment], [data-geneo-family-junction]')
        || overLines && event.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return null;
    const point = geneoPointerToCanvas(event);
    const objects = geneoObjectsOverLines(scene, point);
    if (overLines && !objects.includes(node)) objects.push(node);
    return geneoPickCanvasEdge(scene, point, state.geneoZoom / 100, above, objects);
}

// Whether painted cards show their sockets: all of them with the Connect tool or
// "Always show connection points", otherwise only the card under the pointer.
function geneoAllSocketsShown(scene)
{
    return geneoEffectiveCanvasTool() === 'connect' || !geneoSocketsZoomedOut() && Boolean(scene.diagram?.canvas?.alwaysShowSockets);
}

// Zoomed out past the cutoff, only the Connect tool shows sockets (#957).
function geneoSocketsZoomedOut()
{
    return geneoEffectiveCanvasTool() !== 'connect' && state.geneoZoom / 100 < GENEO_SOCKET_MIN_ZOOM - 1e-6;
}

// The painted socket that the pointer reaches at this point, on a card that shows its
// sockets. Cards kept as page elements have socket buttons of their own.
function geneoConnectSocketAt(scene, event)
{
    if (geneoSceneCurrent() !== scene) return null;
    const all = geneoAllSocketsShown(scene);
    if (!all && (geneoSocketsZoomedOut() || !scene.socketHoverCard || !['select', 'pan'].includes(geneoEffectiveCanvasTool()))) return null;
    // Holding Ctrl to select leaves sockets alone, as it does the socket buttons.
    if (scene.stage.classList.contains('temporary-select-tool') || !scene.stage.contains(event.target)
        || event.target.closest('[data-geneo-waypoint], [data-geneo-family-junction], [data-geneo-port-node]')) return null;
    const point = geneoPointerToCanvas(event);
    // The reach of a .geneo-port, in canvas units like the socket itself.
    const reach = 7 * geneoSocketScale(state.geneoZoom / 100);
    let best = null;
    for (const { key, node } of scene.nodes.query(sceneRect(point.x - reach, point.y - reach, reach * 2, reach * 2)))
    {
        if (!scene.canvasCards?.has(key) || node.type === 'drawing' || !all && key !== scene.socketHoverCard) continue;
        for (const port of ['top', 'right', 'bottom', 'left'])
        {
            const socket = geneoCanvasPointForNode(node, port);
            const distance = Math.hypot(socket.x - point.x, socket.y - point.y);
            if (distance <= reach && (!best || distance < best.distance)) best = { distance, reference: { nodeId: key, port } };
        }
    }
    return best?.reference || null;
}

// The painted card whose sockets show while the pointer is over it, as a page card's
// sockets do on hover. Nothing when every card already shows them.
function geneoSocketHoverCardAt(scene, event, socket)
{
    if (!event || geneoAllSocketsShown(scene) || geneoSocketsZoomedOut() || !['select', 'pan'].includes(geneoEffectiveCanvasTool())
        || !scene.stage.contains(event.target)) return null;
    if (socket) return socket.nodeId;
    const nativeCard = event.target.closest('article[data-geneo-node]');
    const nativeNode = scene.nodeById.get(nativeCard?.dataset.geneoNode);
    const point = geneoPointerToCanvas(event);
    const hit = nativeNode
        ? geneoPickCanvasCard(scene, point, geneoObjectPaintOrder(nativeNode), scene.cardOrder.get(nativeNode.id))
        : geneoPickCanvasCard(scene, point, event.target.closest('.geneo-connections') ? 15 : -Infinity);
    return hit && hit.key !== nativeNode?.id && hit.node.type !== 'drawing' ? hit.key : null;
}

// Where the Connect tool attaches to the line under the pointer, native or painted.
function geneoConnectLineAt(scene, event)
{
    if (geneoSceneCurrent() !== scene || geneoEffectiveCanvasTool() !== 'connect' || !scene.stage.contains(event.target)
        || event.target.closest('[data-geneo-waypoint], [data-geneo-family-junction], [data-geneo-port-node]')) return null;
    const native = event.target.closest('.geneo-connection-hit, .geneo-family-bus-hit, .geneo-segment-hit')
        ?.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    const entry = geneoCanvasEdgeAt(scene, event)?.entry || native && scene.edgeEntries.get(geneoConnectorGroupKey(native));
    if (!entry) return null;
    const lines = (entry.busIds || [entry.key]).map(id => scene.edgeEntries.get(id)).filter(item => item?.points);
    return geneoLineReferenceAt(lines, geneoPointerToCanvas(event), 12 / Math.max(.03, state.geneoZoom / 100));
}

// A person card that shows less than the whole name offers it on hover (#952).
function geneoShowCardNameTitle(scene, event)
{
    const hit = event && scene.stage.contains(event.target) ? geneoPickCanvasCard(scene, geneoPointerToCanvas(event), -Infinity) : null;
    const info = hit?.node.type === 'person' ? scene.cardPaintCache?.get(hit.key)?.personInfo : null;
    const title = info?.nameTruncated ? info.fullName : '';
    if ((scene.stage.getAttribute('title') || '') === title) return;
    if (title) scene.stage.setAttribute('title', title);
    else scene.stage.removeAttribute('title');
}

// The person card that a click would select, outlined as a line under the pointer is (#956).
function geneoHoverPersonCardAt(scene, event)
{
    if (!['select', 'pan'].includes(geneoEffectiveCanvasTool()) || !scene.stage.contains(event.target)) return null;
    const nativeCard = event.target.closest('article[data-geneo-node]');
    const nativeNode = scene.nodeById.get(nativeCard?.dataset.geneoNode);
    const above = nativeNode ? geneoObjectPaintOrder(nativeNode) : event.target.closest('.geneo-connections') ? 15 : -Infinity;
    const hit = geneoPickCanvasCard(scene, geneoPointerToCanvas(event), above, scene.cardOrder.get(nativeNode?.id))
        || (nativeNode && { key: nativeNode.id, node: nativeNode });
    return hit?.node.type === 'person' ? hit.key : null;
}

// Marks the line that a click would select: one branch, or a shared family line with its branches.
function geneoHoverCanvasEdge(scene, event = null)
{
    const hovering = event && event.pointerType !== 'touch' && !event.buttons && !geneoPointerState;
    geneoShowCardNameTitle(scene, hovering ? event : null);
    const socket = hovering ? geneoConnectSocketAt(scene, event) : null;
    const socketCard = hovering ? geneoSocketHoverCardAt(scene, event, socket) : null;
    if ((scene.socketHoverCard || null) !== socketCard)
    {
        scene.socketHoverCard = socketCard;
        scene.selectionOnly = true;
        scene.frame.request();
    }
    if (socket && scene.pointerCard !== socket.nodeId)
    {
        // The card's own socket buttons take over the highlight, the hint and the click.
        scene.pointerCard = socket.nodeId;
        scene.frame.request();
    }
    geneoShowLineAttachPoint(scene, hovering && !socket ? geneoConnectLineAt(scene, event) : null);
    const idle = hovering && geneoEffectiveCanvasTool() !== 'connect' && geneoCanvasEdgeInputActive(scene, event);
    const hit = idle ? geneoCanvasEdgeAt(scene, event) : null;
    const nativeGroup = idle && !hit
        && event.target.closest('.geneo-connection-hit, .geneo-family-bus-hit, .geneo-segment-hit')
            ?.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    const key = hit?.entry.key || (nativeGroup ? geneoConnectorGroupKey(nativeGroup) : null);
    scene.stage.toggleAttribute('data-geneo-line-hover', Boolean(hit));
    const hoverCard = hovering && !key ? geneoHoverPersonCardAt(scene, event) : null;
    if ((scene.hoverCard || null) !== hoverCard)
    {
        scene.hoverCard = hoverCard;
        scene.selectionOnly = true;
        scene.frame.request();
    }
    if ((scene.hoverEdge || null) === key) return;
    scene.hoverEdge = key;
    scene.selectionOnly = true;
    scene.frame.request();
}

function geneoHandleCanvasEdgeInput(scene, event)
{
    const socket = ['pointerdown', 'click'].includes(event.type) && geneoConnectSocketAt(scene, event);
    // A press on a painted socket neither selects nor drags its card.
    if (socket && event.type === 'pointerdown')
    {
        event.stopImmediatePropagation();
        return true;
    }
    const attach = event.type === 'click' && !geneoCanvasRuntime.suppressNodeClick && (socket || geneoConnectLineAt(scene, event));
    if (attach)
    {
        event.stopImmediatePropagation();
        activateGeneographConnectionPoint(attach);
        return true;
    }
    // With the Connect tool a press on a line never drags that line.
    if (event.type === 'pointerdown' && geneoEffectiveCanvasTool() === 'connect' && event.target.closest('.geneo-segment-hit'))
    {
        event.stopImmediatePropagation();
        return true;
    }
    if (!geneoCanvasEdgeInputActive(scene, event)) return false;
    const hit = geneoCanvasEdgeAt(scene, event);
    if (!hit)
    {
        if (event.type === 'pointerdown' && scene.pointerEdge)
        {
            scene.pointerEdge = null;
            if (!event.target.closest('.geneo-connection-hit, .geneo-segment-hit')) clearGeneographConnectionClick();
            scene.frame.request();
        }
        return false;
    }
    if (event.type === 'dblclick') return false;
    const { entry, rail } = hit;
    scene.pointerEdge = entry.key;
    // An object used before must not stay over the controls of this line.
    if (event.type === 'pointerdown') scene.pointerCard = null;
    scene.frame.flush();
    const path = scene.paths.get(entry.key)?.querySelector(entry.busIds
        ? (rail ? '[data-geneo-family-bus-rail]' : '[data-geneo-family-bus]') : '.geneo-connection-hit');
    if (!path) return false;
    if (event.type === 'pointerdown')
    {
        if (rail) startGeneographFamilyBusRailDrag(event, path);
        else if (!entry.busIds) startGeneographSelectedConnectionDrag(event, entry.connection);
    }
    else if (event.type === 'contextmenu')
    {
        event.preventDefault();
        const ids = entry.busIds || [entry.key];
        openGeneographObjectContextMenu(ids[0], event.clientX, event.clientY, 'canvas', ids);
    }
    else if (entry.busIds) handleGeneographFamilyBusSelection(event, path);
    else handleGeneographConnectionClick(event, path);
    event.stopImmediatePropagation();
    return true;
}

function geneoHandleCanvasCardInput(scene, event)
{
    if (geneoSceneCurrent() !== scene || (!scene.canvasCards?.size && !scene.pointerCard)
        || !scene.stage.contains(event.target) || !['select', 'pan', 'connect'].includes(geneoEffectiveCanvasTool()))
        return;
    const nativeCard = event.target.closest('article[data-geneo-node]');
    const nativeNode = scene.nodeById.get(nativeCard?.dataset.geneoNode);
    const nativePath = event.target.closest('.geneo-connections');
    const above = nativeNode ? geneoObjectPaintOrder(nativeNode) : nativePath ? 15 : -Infinity;
    const point = geneoPointerToCanvas(event);
    const nativeGroup = nativePath && event.target.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    const line = nativeGroup && scene.edgeEntries.get(geneoConnectorGroupKey(nativeGroup));
    const hit = line && geneoLineReachable(scene, line, geneoObjectsOverLines(scene, point))
        ? null : geneoPickCanvasCard(scene, point, above, scene.cardOrder.get(nativeNode?.id));
    if (!hit || hit.key === nativeNode?.id)
    {
        if (event.type === 'pointerdown' && scene.pointerCard && nativeNode?.id !== scene.pointerCard)
        {
            scene.pointerCard = null;
            scene.frame.request();
        }
        return;
    }
    scene.pointerCard = hit.key;
    scene.frame.flush();
    const card = scene.cards.get(hit.key);
    const action = card && geneoCardCanvasActions.get(card)?.get(event.type);
    if (!action) return;
    action(event);
    if (event.type === 'pointerdown' && (event.ctrlKey || event.metaKey)
        && (hit.node?.type !== 'panel' || geneoPanelDirectTarget(event, card)))
    {
        event.stopPropagation();
    }
    if (event.type !== 'pointerdown') event.stopImmediatePropagation();
}

function geneoBoardImagePreviewRequest(scene, node)
{
    const source = resolveGeneographImageSource(node, { board: scene.board, diagram: scene.diagram });
    const photo = source.photo;
    if (!source.available || !photo?.src) return null;
    // A known photo size names the exact part that shows; otherwise the whole photo covers the frame.
    const region = geneoImageVisibleRegion(node, source);
    const crop = region ? null : { rotation: 0, zoom: 1, centerX: .5, centerY: .5 };
    return { photo, crop, region, targetSize: Math.max(node.width, node.height), aspect: node.width / node.height };
}

// The part of the photo that the frame shows, as fractions of the photo. A positive crop
// offset moves the photo right and down, as in the crop editor, so the part starts further left.
function geneoImageVisibleRegion(node, source)
{
    const metrics = source.width > 0 && source.height > 0
        ? geneoImageCropMetrics(node, source, node.imageCrop)
        : null;
    if (!metrics) return null;
    const width = node.width / (metrics.width * metrics.zoom);
    const height = node.height / (metrics.height * metrics.zoom);
    return { x: (1 - width) / 2 - metrics.x * width, y: (1 - height) / 2 - metrics.y * height, width, height };
}

function geneoImageSourceKey(node, request = null)
{
    return [
        node?.imageRef?.scope || '',
        node?.imageRef?.id || '',
        request?.photo?.src || '',
        request?.photo?.updatedAt || '',
        Number(request?.photo?.width) || 0,
        Number(request?.photo?.height) || 0
    ].join('|');
}

function geneoImageCropKey(node)
{
    return [node?.imageCrop?.zoom ?? 1, node?.imageCrop?.x ?? 0, node?.imageCrop?.y ?? 0].join('|');
}

function geneoSetImageMediaState(scene, key, patch)
{
    if (!scene || !key) return;
    const states = scene.imageMediaState ??= new Map();
    states.set(key, { ...(states.get(key) || {}), ...patch });
}

function geneoMarkImageMediaFailed(scene, node, reason = 'unavailable', sourceKey = '', cropKey = '', nodeKey = node?.id)
{
    const key = nodeKey || node?.id;
    if (key)
    {
        geneoSetImageMediaState(scene, key, {
            status: 'failed',
            reason,
            sourceKey: sourceKey || geneoImageSourceKey(node),
            cropKey: cropKey || geneoImageCropKey(node),
            readyTextureKey: null
        });
        scene.cardPaintCache?.delete(key);
    }
    scene.lastPublishedSig = null;
    scene.lastCardsPlanKey = null;
    scene.frame?.request?.();
}

function geneoClearImageMediaFailed(scene, node, nodeKey = node?.id)
{
    if (!scene || !node) return;
    const key = nodeKey || node.id;
    if (key)
    {
        scene.imageMediaState?.delete(key);
        scene.cardPaintCache?.delete(key);
    }
    scene.lastPublishedSig = null;
    scene.lastCardsPlanKey = null;
    scene.frame?.request?.();
}

function geneoUpdateScenePortraits(scene, demand, scale)
{
    const leases = scene.portraitLeases ??= new Map();
    const requested = new Set();
    for (const { key, node } of demand)
    {
        const isImage = node.type === 'image';
        if (!isImage && node.type !== 'person') continue;
        const prevMediaState = isImage ? scene.imageMediaState?.get(key) : null;
        if (isImage && prevMediaState?.status === 'failed')
        {
            const currentRequest = geneoBoardImagePreviewRequest(scene, node);
            const currentSourceKey = geneoImageSourceKey(node, currentRequest);
            const currentCropKey = geneoImageCropKey(node);
            if (prevMediaState.sourceKey !== currentSourceKey || prevMediaState.cropKey !== currentCropKey)
            {
                geneoClearImageMediaFailed(scene, node, key);
            }
            else
            {
                continue;
            }
        }
        const card = scene.cards.get(key);
        const portrait = scene.canvasCards?.has(key) ? scene._pixi?.cardViews.get(key)?.portrait : null;
        if (scene.detailByNode?.get(key) === 'marker' || (!isImage && scene.detailByNode?.get(key) === 'label'))
        {
            if (portrait && leases.has(portrait)) requested.add(portrait);
            continue;
        }
        const image = portrait || (!isImage && card?.querySelector?.('[data-geneo-portrait-image]'));
        if (!image) continue;
        requested.add(image);
        const model = scene.personById?.get(node.personId);
        if (!isImage && !model) continue;
        let lease = leases.get(image);
        if (lease)
        {
            lease.ownerScene = scene;
            lease.ownerNode = node;
            lease.ownerKey = key;
        }
        const resizing = typeof geneoPointerState !== 'undefined'
            && geneoPointerState?.kind === 'resize' && geneoPointerState.nodeId === key;
        if (resizing && lease) continue;
        const imageRequest = isImage ? geneoBoardImagePreviewRequest(scene, node) : null;
        const sourceKey = isImage ? geneoImageSourceKey(node, imageRequest) : '';
        const cropKey = isImage ? geneoImageCropKey(node) : '';
        const avatar = isImage ? null : geneoPersonAvatarModel(model);
        const photo = isImage ? imageRequest?.photo : avatar?.photo;
        const source = photo?.src ? portraitThumbnailSource(photo) : '';
        const region = !photo?.src ? null : isImage ? imageRequest.region : avatar.photoRegion;
        const crop = !photo?.src ? null
            : isImage ? imageRequest.crop : region ? null : normalizePersonPhotoCrop(avatar.primaryPhotoCrop);
        const cachedPersonInfo = !isImage ? scene.cardPaintCache?.get(key)?.personInfo : null;
        const personAspect = cachedPersonInfo?.avatarHeight > 0 && cachedPersonInfo?.avatarSize > 0
            ? Math.round((cachedPersonInfo.avatarSize / cachedPersonInfo.avatarHeight) * 1000) / 1000
            : 1;
        const aspect = isImage ? (imageRequest?.aspect || 1) : personAspect;
        const sourceWidth = Number(photo?.width) || 0;
        const sourceHeight = Number(photo?.height) || 0;
        const sourceRevision = photo?.updatedAt || '';
        const mediaKey = isImage
            ? JSON.stringify([
                'image', sourceKey, source, photo?.src || '',
                sourceWidth, sourceHeight, sourceRevision, region, crop, aspect
            ])
            : JSON.stringify([
                'person', avatar?.primaryPhotoId || '', source, photo?.src || '',
                sourceWidth, sourceHeight, sourceRevision, region, crop, aspect
            ]);
        if (!lease || lease.mediaKey !== mediaKey)
        {
            if (!photo?.src)
            {
                if (lease)
                {
                    lease.token = null;
                    lease.current?.();
                    lease.pending?.();
                    image.clear?.();
                    if (!portrait)
                    {
                        image.removeAttribute?.('src');
                        image.closest?.('.person-avatar-media')?.removeAttribute('data-geneo-portrait-ready');
                    }
                    leases.delete(image);
                }
                if (isImage)
                {
                    geneoMarkImageMediaFailed(scene, node, 'missing-source', sourceKey, cropKey, key);
                }
                continue;
            }
            const sourceTokens = scene.portraitSources ??= new Map();
            if (!sourceTokens.has(source)) sourceTokens.set(source, sourceTokens.size + 1);
            if (lease)
            {
                lease.token = null;
                lease.pending?.();
            }
            lease = { mediaKey, sourceKey, cropKey, ownerScene: scene, ownerNode: node, ownerKey: key,
                currentSourceKey: lease?.currentSourceKey || '',
                current: lease?.current, currentKey: lease?.currentKey, source, original: photo.src, region, crop,
                sourcePixels: sourceWidth * sourceHeight || 0,
                targetSize: imageRequest?.targetSize
                    || geneoPersonCardPhotoBaseSize(geneoPersonCardEffectiveSettings(node, scene.diagram, model)),
                aspect,
                base: JSON.stringify([sourceTokens.get(source), sourceRevision, sourceWidth, sourceHeight, region, crop, aspect]) };
            leases.set(image, lease);
        }
        const size = (isImage ? Math.max(node.width, node.height) : Math.min(node.width, node.height, lease.targetSize)) * scale;
        const tier = isImage && size > 512 ? (size > 1024 ? 2048 : 1024) : portraitThumbnailTier(size);
        const keyForTier = lease.base + ':' + tier;
        // A preview refused for lack of memory is asked for again once it fits.
        const waiting = lease.requestKey === keyForTier && lease.refused;
        if (lease.requestKey === keyForTier && !(waiting && !lease.pending && scene.portraitCache.hasRoom(waiting))) continue;
        lease.refused = null;
        lease.requestKey = keyForTier;
        lease.pending?.();
        lease.pending = null;
        const token = lease.token = {};
        if (lease.currentKey === keyForTier) continue;
        const isCurrentAsyncOwner = () =>
        {
            const liveScene = lease.ownerScene;
            if (!liveScene || liveScene.disposed || liveScene.portraitLeases !== leases) return null;
            if (leases.get(image) !== lease || lease.token !== token || (!portrait && !image.isConnected)) return null;
            if (portrait && liveScene._pixi?.cardViews && liveScene._pixi.cardViews.get(key)?.portrait !== portrait) return null;
            return liveScene;
        };
        const publishOriginal = (reason = 'decode-failed') =>
        {
            const liveScene = isCurrentAsyncOwner();
            if (!liveScene) return;
            if (lease.current && (!isImage || lease.currentSourceKey === lease.sourceKey)) return;
            if (lease.current)
            {
                lease.current();
                image.clear?.();
                lease.current = null;
                lease.currentKey = null;
                lease.currentSourceKey = '';
            }
            if (!portrait) image.src = lease.original;
            else if (isImage) geneoMarkImageMediaFailed(liveScene, lease.ownerNode || node, reason, lease.sourceKey, lease.cropKey, key);
        };
        if (!lease.source)
        {
            publishOriginal('unsupported-source');
            continue;
        }
        if (isImage)
        {
            geneoSetImageMediaState(scene, key, {
                status: lease.current && lease.currentSourceKey === lease.sourceKey ? 'ready' : 'pending',
                reason: lease.current && lease.currentSourceKey === lease.sourceKey ? 'ready' : 'preparing',
                sourceKey: lease.sourceKey,
                cropKey: lease.cropKey,
                readyTextureKey: lease.current ? image.textureKey?.() || null : null
            });
        }
        const cache = scene.portraitCache ??= createPortraitThumbnailCache();
        const currentTier = lease.currentKey?.startsWith(lease.base + ':') ? Number(lease.currentKey.slice(lease.base.length + 1)) : 0;
        const requestTier = requestedTier =>
        {
            const requestedKey = lease.base + ':' + requestedTier;
            // Small previews, and those that replace a larger one, may use the last of the memory.
            const spare = requestedTier > portraitThumbnailLimits.tiers[1] && currentTier < requestedTier;
            lease.pending = cache.subscribe(requestedKey,
                { source: lease.source, crop: lease.crop, region: lease.region, aspect: lease.aspect, tier: requestedTier, sourcePixels: lease.sourcePixels, spare },
                (url, refused) =>
                {
                    if (!url && refused)
                    {
                        if (!isCurrentAsyncOwner()) return;
                        lease.pending = null;
                        lease.refused = refused;
                        const smaller = requestedTier / 2;
                        if (smaller >= portraitThumbnailLimits.tiers[0] && smaller > currentTier) requestTier(smaller);
                        return;
                    }
                    if (!url)
                    {
                        publishOriginal('decode-failed');
                        return;
                    }
                    const ready = new Image();
                    ready.src = url;
                    ready.decode().then(() =>
                    {
                        const liveScene = isCurrentAsyncOwner();
                        if (!liveScene) return;
                        if (portrait)
                        {
                            portrait.publish(ready);
                            if (isImage)
                            {
                                geneoSetImageMediaState(liveScene, key, {
                                    status: 'ready',
                                    reason: 'ready',
                                    sourceKey: lease.sourceKey,
                                    cropKey: lease.cropKey,
                                    readyTextureKey: ready.src
                                });
                                liveScene.lastCardsPlanKey = null;
                            }
                            liveScene.lastPublishedSig = null;
                            liveScene.frame?.request?.();
                        }
                        else
                        {
                            image.src = url;
                            image.closest('.person-avatar-media')?.setAttribute('data-geneo-portrait-ready', '');
                        }
                        lease.current?.();
                        lease.currentKey = requestedKey;
                        lease.currentSourceKey = lease.sourceKey || '';
                        lease.current = lease.pending;
                        lease.pending = null;
                    }).catch(() => publishOriginal('decode-failed'));
                });
            if (!lease.pending) lease.refused ||= {};
        };
        requestTier(tier);
    }
    let released = false;
    for (const [image, lease] of leases)
    {
        if (requested.has(image)) continue;
        released = true;
        lease.token = null;
        leases.delete(image);
        if (image.clear) image.clear();
        else
        {
            image.removeAttribute('src');
            image.closest('.person-avatar-media')?.removeAttribute('data-geneo-portrait-ready');
        }
        lease.current?.();
        lease.pending?.();
    }
    // The memory just released can serve a refused preview, so the next frame must not be skipped.
    scene.portraitRetry = released && [...leases.values()].some(lease => lease.refused);
    if (scene.portraitRetry) scene.frame?.request?.();
}

function geneoPresentSceneCards(scene, visible, pinned, camera, nativeOnly = new Set())
{
    const required = new Map();
    const visibleForPixi = [];
    for (const entry of visible)
    {
        if (!geneoNodeEffectiveVisible(entry.node) || required.has(entry.key)) continue;
        required.set(entry.key, entry);
        visibleForPixi.push(entry);
    }
    for (const key of pinned)
    {
        const node = scene.nodeById?.get(key);
        if (node && geneoNodeEffectiveVisible(node)) required.set(key, { key, node });
    }
    const pixiReady = typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.ensureReady(scene);
    const keepMounted = key => pinned.has(key)
        || (required.has(key) && (nativeOnly.has(key)
            || (!geneoImageHasPixiCoverage(scene, key, required.get(key).node) && scene.cards.has(key))));
    for (const [key, card] of scene.cards)
    {
        if (keepMounted(key)) continue;
        card.remove();
        scene.cards.delete(key);
    }
    let geometryChanged = false;
    const recordGeometry = nodes =>
    {
        geneoUpdateSceneGeometry(nodes);
        geometryChanged = true;
    };
    const measure = (stageName, fn) => typeof appPerf === 'undefined' ? fn() : appPerf.geneoMeasure(stageName, fn);
    const patchedNodes = [];
    const patchedCards = [];
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed?.('Geneograph');
    const patch = ({ key, node }) =>
    {
        const template = document.createElement('template');
        template.innerHTML = renderGeneographObject(node).trim();
        const card = template.content.firstElementChild;
        if (!card) return;
        const rank = scene.cardOrder.get(key);
        let next = null;
        let nextRank = Infinity;
        for (const [id, element] of scene.cards)
        {
            const candidate = scene.cardOrder.get(id);
            if (candidate <= rank || candidate >= nextRank) continue;
            next = element;
            nextRank = candidate;
        }
        scene.stage.insertBefore(card, next);
        scene.cards.set(key, card);
        if (trace)
        {
            appPerf.count(trace, 'sceneHtmlCardsMounted', 1, true);
            appPerf.count(trace, pinned.has(key) ? 'sceneHtmlOverlayMounts' : 'sceneHtmlFallbackMounts', 1, true);
        }
        measure('binding', () => bindGeneographCanvasObjects(card));
        patchedNodes.push(node);
        patchedCards.push(card);
    };
    const runAutoSizeBatch = () =>
    {
        if (!patchedNodes.length) return;
        const nodes = patchedNodes.splice(0);
        const cards = patchedCards.splice(0);
        measure('autoSize', () =>
        {
            syncGeneographAutoPersonCardHeights(nodes, recordGeometry);
            syncGeneographPersonCardTextFit(scene.stage, state.geneoZoom / 100, cards);
            syncGeneographAutoPlaceSizes(nodes, recordGeometry);
        });
    };
    for (const entry of required.values())
        if (pinned.has(entry.key) && !scene.cards.has(entry.key)) patch(entry);
    const visibleDemand = [...required.values()].filter(entry => !pinned.has(entry.key));
    const pixiInitializing = !pixiReady
        && Boolean(typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.getStatus?.(scene)?.initializing);
    const selectionOnly = Boolean(scene.selectionOnly);
    const nativeDemand = (selectionOnly || pixiInitializing) ? []
        : visibleDemand.filter(entry => nativeOnly.has(entry.key)
            || (!geneoImageHasPixiCoverage(scene, entry.key, entry.node) && scene.cards.has(entry.key)));
    const now = () => performance.now();
    const deadline = now() + GENEO_CARD_BUDGET_MS;
    const admission = hydrateSceneLayer({ visible: nativeDemand, overscan: [],
        ready: entry => scene.cards.has(entry.key), patch,
        limit: GENEO_CARD_PATCH_LIMIT, deadline, now });
    runAutoSizeBatch();
    const usesCanvas = measure('scene', () => geneoPresentObjectCanvases(scene, camera,
        visibleForPixi, pinned, nativeOnly));
    if (usesCanvas)
    {
        for (const [key, card] of scene.cards)
        {
            if (pinned.has(key) || nativeOnly.has(key) || !scene.canvasCards.has(key)) continue;
            if (!geneoImageHasPixiCoverage(scene, key, scene.nodeById?.get(key))) continue;
            card.remove();
            scene.cards.delete(key);
        }
    }
    for (const [key, card] of scene.cards)
    {
        const detail = scene.detailByNode?.get(key);
        if (detail && card.dataset.geneoDetail !== detail) card.dataset.geneoDetail = detail;
        const pinnedCard = pinned.has(key);
        if (card.hasAttribute?.('data-geneo-pinned-card') !== pinnedCard) card.toggleAttribute?.('data-geneo-pinned-card', pinnedCard);
    }
    if (geometryChanged)
    {
        const svg = scene.stage.querySelector('.geneo-connections');
        if (svg) renderGeneographConnectors(svg);
    }
    if (scene.personById && typeof createPortraitThumbnailCache === 'function')
        scene.portraitDemand = [...required.values()];
    scene.pendingCardHydration = Boolean(admission.pending || pixiInitializing);
    if (scene.pendingCardHydration) scene.frame.request();
}

function geneoPresentSceneConnectorGroups(scene, visible, pinned, camera)
{
    const svg = scene.svg;
    if (!svg) return;
    const selected = geneoSelectedConnectionIdSet();
    if (typeof geneoEffectiveCanvasTool === 'function' && geneoEffectiveCanvasTool() === 'connect')
        for (const entry of visible)
            if (scene.edgeEntries.get(entry.key)?.connection?.kind === 'family-partner') pinned.add(entry.key);
    const { runs } = geneoConnectorCanvasPlan(scene, camera, visible, pinned, selected);
    const transferableEntries = runs[0]?.entries || [];
    const transferable = new Set(transferableEntries.map(entry => entry.key));
    const required = new Set([...visible.map(entry => entry.key), ...pinned]);
    for (const [key, group] of scene.paths)
    {
        if (required.has(key) && (!transferable.has(key) || pinned.has(key))) continue;
        group.remove();
        scene.paths.delete(key);
    }
    const compare = (first, second) => geneoCompareConnectorEntries(scene, first, second, selected);
    const previewRef = svg.querySelector?.('[data-geneo-connection-preview], [data-geneo-pencil-preview]') || null;
    let orderedPaths = null;
    const ensureOrderedPaths = () =>
    {
        if (orderedPaths) return orderedPaths;
        orderedPaths = [];
        for (const [otherKey, otherGroup] of scene.paths)
        {
            const other = scene.edgeEntries.get(otherKey);
            if (other) orderedPaths.push({ key: otherKey, group: otherGroup, entry: other });
        }
        orderedPaths.sort((first, second) => compare(first.entry, second.entry));
        return orderedPaths;
    };
    const patch = ({ key }) =>
    {
        const entry = scene.edgeEntries.get(key);
        if (!entry?.markup) return;
        const container = document.createElementNS(svg.namespaceURI, 'svg');
        container.innerHTML = entry.markup;
        const group = container.firstElementChild;
        if (entry.connection)
        {
            const active = selected.has(key);
            group.classList.toggle('selected', active);
            group.querySelectorAll('[data-geneo-segment], [data-geneo-waypoint]').forEach(control => control.remove());
            if (active)
            {
                const { segments, waypoints } = renderGeneographConnectionSelectionControls(entry.connection,
                    entry.points, entry.style, entry.bus);
                group.querySelector('.geneo-connection-line').insertAdjacentHTML('beforebegin', segments);
                const junction = group.querySelector('.geneo-family-junction');
                if (junction) junction.insertAdjacentHTML('beforebegin', waypoints);
                else group.insertAdjacentHTML('beforeend', waypoints);
            }
        }
        else if (entry.busIds) group.classList.toggle('selected', entry.busIds.every(id => selected.has(id)));
        const list = ensureOrderedPaths();
        let low = 0, high = list.length;
        while (low < high)
        {
            const mid = (low + high) >> 1;
            if (compare(list[mid].entry, entry) <= 0) low = mid + 1;
            else high = mid;
        }
        const reference = low < list.length ? list[low].group : previewRef;
        svg.insertBefore(group, reference);
        list.splice(low, 0, { key, group, entry });
        scene.paths.set(key, group);
        bindGeneographConnectorGroups(group);
    };
    for (const key of pinned)
        if (required.has(key) && !scene.paths.has(key)) patch({ key });
    const selectionOnly = Boolean(scene.selectionOnly);
    const nonTransferableVisible = selectionOnly ? [] : visible.filter(entry => !transferable.has(entry.key) && !pinned.has(entry.key));
    const now = () => performance.now();
    const admission = hydrateSceneLayer({ visible: nonTransferableVisible, overscan: [],
        ready: entry => scene.paths.has(entry.key) || !scene.edgeEntries.get(entry.key)?.markup, patch,
        limit: GENEO_EDGE_PATCH_LIMIT, deadline: now() + GENEO_CARD_BUDGET_MS, now });
    const usesCanvas = typeof appPerf === 'undefined'
        ? geneoPaintConnectorCanvas(scene, camera, runs)
        : appPerf.geneoMeasure('scene', () => geneoPaintConnectorCanvas(scene, camera, runs));
    scene.lastEdgeRuns = runs;
    if (usesCanvas)
    {
        for (const entry of transferableEntries)
        {
            if (pinned.has(entry.key)) continue;
            const group = scene.paths.get(entry.key);
            if (group)
            {
                group.remove();
                scene.paths.delete(entry.key);
            }
        }
    }
    for (const [key, group] of scene.paths)
    {
        const paintBase = usesCanvas && Boolean(scene.edgeEntries.get(key)?.stroke);
        if (group.hasAttribute?.('data-geneo-edge-base-in-pixi') !== paintBase)
            group.toggleAttribute?.('data-geneo-edge-base-in-pixi', paintBase);
    }
    scene.pendingEdgeHydration = Boolean(admission.pending);
    if (scene.pendingEdgeHydration) scene.frame.request();
}

function geneoSyncConnectorPresentation(scene)
{
    const runtime = geneoCanvasRuntime;
    const svg = scene.stage.querySelector('.geneo-connections');
    if (scene.svg !== svg || scene.connectionEntries !== runtime.sceneConnectionEntries)
    {
        scene.svg = svg;
        scene.connectionEntries = runtime.sceneConnectionEntries;
        geneoSyncSceneConnectionIndex(scene, runtime.sceneConnectionEntries);
        scene.edgeEntries = new Map((runtime.sceneConnectionEntries || []).map(entry => [entry.key, entry]));
        scene.edgeOrder = new Map([...scene.edgeEntries.keys()].map((key, index) => [key, index]));
        scene.paths = new Map([...svg?.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]') || []]
            .map(group => [geneoConnectorGroupKey(group), group]));
        scene.busKeys = new Map();
        for (const entry of scene.edgeEntries.values())
            for (const id of entry.busIds || [])
                scene.busKeys.set(id, entry.key);
    }
}

function geneoPresentSceneVisibility(scene, snapshot = null)
{
    if (typeof appPerf !== 'undefined' && appPerf.enabled?.('Geneograph') && !appPerf.currentDetailed?.('Geneograph')
        && typeof appPerf.geneoAction === 'function')
        return appPerf.geneoAction('scenePass', () => geneoPresentSceneVisibilityBody(scene, snapshot));
    return geneoPresentSceneVisibilityBody(scene, snapshot);
}

function geneoChartActionsDemand(scene)
{
    const selected = geneoSelectedNodeIdSet();
    const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
    const demand = new Set();
    for (const [key, card] of scene.cards || [])
    {
        const cardStyle = card.dataset?.geneoPersonCardStyle;
        if (!(typeof geneoIsChartLayoutStyle === 'function' ? geneoIsChartLayoutStyle(cardStyle) : ['chart', 'compact', 'portrait', 'details'].includes(cardStyle))) continue;
        if ((selected.has(key) && (touch || card.matches?.(':hover')))
            || card.matches?.(':focus-visible, :has(:focus-visible)')) demand.add(key);
    }
    return demand;
}

function geneoPresentSceneVisibilityBody(scene, snapshot = null)
{
    const runtime = geneoCanvasRuntime;
    const { stage, wrap } = scene;
    const bounds = runtime.bounds;
    if (!bounds) return;
    const snap = snapshot && typeof snapshot === 'object' ? snapshot : null;
    const draft = typeof geneoPaintRuntime === 'undefined' ? null : geneoPaintRuntime.draft;
    if (draft?.previewDirty && draft.diagram === scene.diagram
        && typeof geneoRefreshDraftPaintPresentation === 'function')
        geneoRefreshDraftPaintPresentation(draft, scene);
    geneoSyncConnectorPresentation(scene);
    // Read viewport dimensions once before writing any DOM state to avoid forced layout.
    const clientWidth = snap ? snap.clientWidth : wrap.clientWidth;
    const clientHeight = snap ? snap.clientHeight : wrap.clientHeight;
    if (!clientWidth || !clientHeight)
    {
        // An inactive layout is neither a valid viewport nor a reason to
        // change a focused element's visibility.
        return;
    }
    const diagTrace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    const zoom = state.geneoZoom / 100;
    const canvas = snap?.camera || (snap && Number.isFinite(snap.scrollLeft) && Number.isFinite(snap.scrollTop)
        ? { x: -snap.scrollLeft - bounds.left * zoom, y: -snap.scrollTop - bounds.top * zoom, k: zoom }
        : geneoScrollCamera(wrap, bounds, zoom));
    const viewport = { clientWidth, clientHeight,
        scrollLeft: snap?.scrollLeft ?? wrap.scrollLeft, scrollTop: snap?.scrollTop ?? wrap.scrollTop };
    const panDiagnostic = geneoCanvasRuntime.pendingPanDiagnostic;
    if (panDiagnostic?.wrap === wrap)
    {
        geneoCanvasRuntime.pendingPanDiagnostic = null;
        if (!snap?.camera && typeof appPerf !== 'undefined')
        {
            const maxLeft = Math.max(0, bounds.width * zoom - clientWidth);
            const maxTop = Math.max(0, bounds.height * zoom - clientHeight);
            const active = geneoCanvasRuntime.activeZoomCamera;
            appPerf.geneoCameraSample?.('pan', { after: canvas,
                before: scene.lastDiagnosticCamera,
                expected: { x: canvas.x + viewport.scrollLeft - panDiagnostic.left,
                    y: canvas.y + viewport.scrollTop - panDiagnostic.top, k: canvas.k },
                viewport: [clientWidth, clientHeight], scroll: [viewport.scrollLeft, viewport.scrollTop],
                pan: panDiagnostic.pan, bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
                clamped: panDiagnostic.left < 0 || panDiagnostic.top < 0
                    || (!active && (panDiagnostic.left > maxLeft || panDiagnostic.top > maxTop)) });
        }
    }
    if (diagTrace) scene.lastDiagnosticCamera = canvas;
    const visible = sceneViewport(canvas, clientWidth, clientHeight);
    const pinnedNodes = new Set();
    const nativeOnly = new Set();
    const pinnedEdges = new Set();
    const focused = document.activeElement;
    const card = focused?.closest('article[data-geneo-node]');
    const path = focused?.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    if (card && stage.contains(card)) pinnedNodes.add(card.dataset.geneoNode);
    if (card && focused?.closest('.geneo-node-content')) nativeOnly.add(card.dataset.geneoNode);
    if (path && stage.contains(path))
        pinnedEdges.add(geneoConnectorGroupKey(path));
    for (const id of [scene.pointerCard, state.selectedGeneoNodeId, state.geneoInlineEditNodeId, geneoImageCropRuntime?.nodeId,
        state.geneoConnectionDraft?.nodeId, geneoPointerState?.nodeId])
        if (id) pinnedNodes.add(id);
    if (state.geneoInlineEditNodeId) nativeOnly.add(state.geneoInlineEditNodeId);
    if (geneoImageCropRuntime?.nodeId) nativeOnly.add(geneoImageCropRuntime.nodeId);
    // The gesture owner needs native controls. Other moved records remain in
    // the scene index and are painted from current geometry when visible.
    const draggedEdges = [scene.pointerEdge, state.selectedGeneoConnectionId, geneoPointerState?.connectionId,
        geneoPointerState?.kind === 'family-bus-rail' ? geneoPointerState.connectionIds?.[0] : null];
    for (const id of draggedEdges)
    {
        if (!id) continue;
        pinnedEdges.add(id);
        const busKey = scene.busKeys?.get(id);
        if (busKey) pinnedEdges.add(busKey);
    }

    const pixiStatus = typeof GeneoPixiRenderer !== 'undefined' ? GeneoPixiRenderer.getStatus?.(scene) : null;
    geneoUpdateSceneGraphicsStatus(scene, pixiStatus);
    const pixiReady = Boolean(pixiStatus?.ready && !pixiStatus?.contextLost);
    const activeDirtyViews = Boolean(typeof GeneoPixiRenderer !== 'undefined'
        && (GeneoPixiRenderer.hasDirtyVisibleViews
            ? GeneoPixiRenderer.hasDirtyVisibleViews(scene)
            : GeneoPixiRenderer.hasDirtyViews?.(scene)));
    const dpr = Math.min(2, typeof devicePixelRatio !== 'undefined' && Number.isFinite(devicePixelRatio)
        ? devicePixelRatio
        : (typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio) ? window.devicePixelRatio : 1));
    const selNodesKey = `${state.selectedGeneoNodeId || ''}:${state.selectedGeneoNodeIds?.join(',') || ''}`;
    const selEdgesKey = `${state.selectedGeneoConnectionId || ''}:${state.selectedGeneoConnectionIds?.join(',') || ''}`;
    const actionDemand = geneoChartActionsDemand(scene);
    const actionDemandKey = [...actionDemand].join(',');
    const pinnedNodesKey = [...pinnedNodes].join(',');
    const pinnedEdgesKey = [...pinnedEdges].join(',');
    const highlight = geneoCanvasRuntime.objectHighlight || 'none';
    const zooming = Boolean(geneoCanvasRuntime.zooming);
    const geomRev = scene.objectGeometryRevision || 0;
    const boardModified = scene.board?.modifiedAt || '';
    const themeKey = typeof state !== 'undefined' ? (state.theme || '') : '';
    const publishSig = [
        Math.round(canvas.x * 1000) / 1000, Math.round(canvas.y * 1000) / 1000, Math.round(canvas.k * 10000) / 10000,
        Math.round(dpr * 1000) / 1000,
        clientWidth, clientHeight,
        viewport.scrollLeft, viewport.scrollTop,
        bounds.left, bounds.top, bounds.width, bounds.height,
        selNodesKey, selEdgesKey,
        pinnedNodesKey, pinnedEdgesKey, actionDemandKey, geneoPointerState?.kind === 'resize' ? 1 : 0,
        [...nativeOnly].join(','),
        highlight, zooming ? 1 : 0, geomRev,
        typeof geneoConnectionTargetsKey === 'function' ? geneoConnectionTargetsKey() : '',
        scene.connectionEntries?.length || 0,
        boardModified, themeKey,
        scene.selectionOnly ? 1 : 0,
        pixiReady ? 1 : 0,
        pixiStatus?.failed ? 1 : 0,
        scene.canvasUnavailable ? 1 : 0,
        scene.edgeCanvasUnavailable ? 1 : 0,
        activeDirtyViews ? 1 : 0,
        scene.cardPaintCache?.size || 0
    ].join('|');

    if (publishSig === scene.lastPublishedSig
        && !scene.pendingCardHydration
        && !scene.pendingEdgeHydration
        && !activeDirtyViews
        && !draft?.previewDirty
        && !scene.selectionOnly)
    {
        if (diagTrace)
        {
            appPerf.count(diagTrace, 'scenePasses', 1, true);
            appPerf.count(diagTrace, 'sceneDuplicatePasses', 1, true);
        }
        return;
    }

    const hideLabels = scene.diagram?.canvas?.semanticZoom !== false && canvas.k * 24 < 11;
    if (scene.hideLabels !== hideLabels)
    {
        stage.toggleAttribute?.('data-geneo-hide-connection-labels', hideLabels);
        scene.hideLabels = hideLabels;
    }
    if (diagTrace) appPerf.count(diagTrace, 'scenePasses', 1, true);

    let visibleNodes;
    const queryScene = () =>
    {
        visibleNodes = scene.nodes.query(visible);
        const details = scene.detailByNode ??= new Map();
        const enabled = scene.diagram?.canvas?.semanticZoom !== false;
        const inspected = new Set();
        const checkDetail = (key, node) =>
        {
            if (!node || inspected.has(key)) return;
            inspected.add(key);
            const previous = details.get(key);
            const editing = state.geneoInlineEditNodeId === key || draft?.nodeId === key;
            const style = node.personCard?.custom && node.personCard.style || scene.diagram?.personCardDefaults?.style;
            const isChartStyle = typeof geneoIsChartLayoutStyle === 'function'
                ? geneoIsChartLayoutStyle(style)
                : ['chart', 'compact', 'portrait', 'details'].includes(style);
            const detail = geneoObjectDetailStage(node, canvas.k, previous, enabled && !editing, isChartStyle);
            const chart = node.type === 'person' && isChartStyle;
            const chartMetrics = scene.chartCardMetrics ??= new Map();

            const metrics = chart ? sceneChartCardMetrics(node.width, node.height, detail, canvas.k, actionDemand.has(key)) : null;
            const metricsChanged = chartMetrics.get(key)?.key !== metrics?.key;
            if (metrics) chartMetrics.set(key, metrics);
            else chartMetrics.delete(key);
            const initials = chart && scenePersonCardUsesInitials(detail, node.width * canvas.k);
            const labelInitials = scene.chartLabelInitials ??= new Set();
            const initialsChanged = labelInitials.has(key) !== initials;
            if (initials) labelInitials.add(key);
            else labelInitials.delete(key);
            if (previous !== detail || initialsChanged || metricsChanged)
            {
                details.set(key, detail);
                scene.cardPaintCache?.delete(key);
            }
            if (geneoHasFormattedText(node, scene.board))
                nativeOnly.add(key);
        };
        for (const entry of visibleNodes) checkDetail(entry.key, entry.node);
        for (const key of pinnedNodes) checkDetail(key, scene.nodeById?.get(key));
    };
    const measure = (stageName, fn) => typeof appPerf === 'undefined' ? fn() : appPerf.geneoMeasure(stageName, fn);
    measure('sceneQuery', queryScene);

    const pixiPass = typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.beginScenePass(scene);
    const richCandidates = pixiPass && typeof GeneoPixiRenderer.prepareRichText === 'function'
        ? visibleNodes.filter(entry => geneoHasFormattedText(entry.node, scene.board)
            && draft?.diagram !== scene.diagram
            && entry.key !== state.geneoInlineEditNodeId && entry.key !== card?.dataset.geneoNode
            && geneoNodeEffectiveVisible(entry.node))
        : null;
    if (richCandidates)
        GeneoPixiRenderer.prepareRichText(scene, richCandidates, scene.detailByNode, nativeOnly, themeKey, false);
    const visiblePanels = visibleNodes.filter(entry => entry.node?.type === 'panel' && geneoNodeEffectiveVisible(entry.node));
    const visibleDirtyViews = Boolean(typeof GeneoPixiRenderer !== 'undefined'
        && (GeneoPixiRenderer.hasDirtyVisibleViews
            ? GeneoPixiRenderer.hasDirtyVisibleViews(scene, visibleNodes)
            : GeneoPixiRenderer.hasDirtyViews?.(scene)));
    const visibleNodeKeys = visibleNodes.map(entry => entry.key).join(',');
    const cardsPlanKey = pixiReady && !scene.canvasUnavailable && !scene.pendingCardHydration && !visibleDirtyViews && !draft?.previewDirty
        ? [visibleNodeKeys, pinnedNodesKey, [...nativeOnly].join(','),
            visibleNodes.map(entry => scene.chartCardMetrics?.get(entry.key)?.key || scene.detailByNode.get(entry.key)).join(','), zooming ? 1 : 0, scene.selectionOnly ? 1 : 0,
            geomRev, boardModified, themeKey, scene.cards.size, scene.cardPaintCache?.size || 0].join('|')
        : null;

    const preConnEntries = scene.connectionEntries;
    let cardFastHit = false;
    let edgeFastHit = false;
    let pixiPresented = false;
    let visibleEdges = [];
    try
    {
        if (cardsPlanKey && cardsPlanKey === scene.lastCardsPlanKey && scene.lastCardRuns)
        {
            cardFastHit = true;
            scene._pixiCameraOnlyFast = true;
            measure('scene', () => GeneoPixiRenderer.presentCards(scene, canvas, scene.lastCardRuns));
        }
        else
        {
            measure('cards', () => geneoPresentSceneCards(scene, visibleNodes, pinnedNodes, canvas, nativeOnly));
            scene.lastCardsPlanKey = cardsPlanKey;
        }

        for (const id of pinnedNodes)
        {
            const card = scene.cards.get(id);
            if (!card) continue;
            const metrics = scene.chartCardMetrics?.get(id);
            if (metrics && typeof geneoSyncChartNativeCard === 'function')
                geneoSyncChartNativeCard(card, scene.nodeById.get(id), scene, metrics);
        }

        geneoSyncConnectorPresentation(scene);
        visibleEdges = measure('sceneQuery', () => scene.edges.query(visible));
        const postGeomRev = scene.objectGeometryRevision || 0;
        const visibleEdgeKeys = pixiReady && !scene.edgeCanvasUnavailable && !scene.pendingEdgeHydration
            && scene.paths?.size === 0 && (typeof geneoEffectiveCanvasTool !== 'function' || geneoEffectiveCanvasTool() !== 'connect')
            ? visibleEdges.map(entry => entry.key).join(',')
            : null;
        const edgesPlanKey = visibleEdgeKeys !== null
            ? [visibleEdgeKeys, pinnedEdgesKey, selEdgesKey,
                zooming ? 1 : 0, scene.selectionOnly ? 1 : 0,
                scene.connectionEntries?.length || 0, postGeomRev].join('|')
            : null;

        if (edgesPlanKey && edgesPlanKey === scene.lastEdgesPlanKey && scene.lastEdgeRuns)
        {
            edgeFastHit = true;
            measure('scene', () => GeneoPixiRenderer.presentEdges(scene, canvas, scene.lastEdgeRuns));
        }
        else
        {
            measure('connectors', () => geneoPresentSceneConnectorGroups(scene, visibleEdges, pinnedEdges, canvas));
            scene.lastEdgesPlanKey = edgesPlanKey;
        }

        geneoSyncConnectionTargets(scene);

        // Newly admitted rich content already has the styles the texture must preserve.
        if (richCandidates && !zooming)
            GeneoPixiRenderer.prepareRichText(scene, richCandidates, scene.detailByNode, new Set(), themeKey, true);
        if (pixiPass && typeof GeneoPixiRenderer.presentPanels === 'function')
            GeneoPixiRenderer.presentPanels(scene, canvas, visiblePanels.filter(entry => !scene.canvasCards.has(entry.key)));
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
        if (trace)
        {
            if (cardFastHit || edgeFastHit) appPerf.count(trace, 'sceneCameraFastPasses', 1, true);
            appPerf.count(trace, 'sceneAdmittedCards', scene.cards.size);
            appPerf.count(trace, 'sceneCanvasCards', scene.canvasCards.size);
            appPerf.count(trace, 'sceneAdmittedConnectorGroups', scene.paths?.size || 0);
            appPerf.count(trace, 'sceneVisibleConnectorGroups', visibleEdges.length);
            appPerf.count(trace, 'sceneCanvasConnectorStrokes', scene.canvasEdges?.size || 0);
            appPerf.count(trace, 'sceneCanvasConnectorStrokeWrites', scene.edgeStrokeWrites || 0);
        }
    }
    finally
    {
        if (pixiPass) pixiPresented = Boolean(GeneoPixiRenderer.endScenePass(scene, canvas, viewport));
        if (scene.portraitDemand)
            measure('portraitDemand', () => geneoUpdateScenePortraits(scene, scene.portraitDemand, canvas.k));
        for (const [key, mountedCard] of scene.cards)
        {
            const mountedNode = scene.nodeById?.get(key);
            if (mountedNode?.type !== 'image') continue;
            const hasCoverage = Boolean(scene.canvasCards?.has(key) && geneoImageHasPixiCoverage(scene, key, mountedNode));
            const asOverlay = hasCoverage && pinnedNodes.has(key);
            if (mountedCard.hasAttribute?.('data-geneo-canvas-overlay') !== asOverlay) mountedCard.toggleAttribute?.('data-geneo-canvas-overlay', asOverlay);
        }
        const diagPostTrace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
        if (diagPostTrace)
        {
            let readyImages = 0, markerImages = 0, fallbackImages = 0, pendingImages = 0;
            for (const entry of visibleNodes)
            {
                if (entry.node?.type !== 'image' || !geneoNodeEffectiveVisible(entry.node)) continue;
                if (scene.imageMediaState?.get(entry.key)?.status === 'failed') fallbackImages++;
                else if (scene.canvasCards?.has(entry.key) && scene.detailByNode?.get(entry.key) === 'marker') markerImages++;
                else if (scene.canvasCards?.has(entry.key) && scene._pixi?.cardViews?.get(entry.key)?.portrait?.hasReadyTexture?.()) readyImages++;
                else pendingImages++;
            }
            appPerf.count(diagPostTrace, 'pixiImageReady', readyImages);
            appPerf.count(diagPostTrace, 'pixiImageMarker', markerImages);
            appPerf.count(diagPostTrace, 'pixiImageFallback', fallbackImages);
            appPerf.count(diagPostTrace, 'pixiImagePending', pendingImages);
            if (scene.prematureImageHideBlocked)
                appPerf.count(diagPostTrace, 'pixiImagePrematureHideBlocked', scene.prematureImageHideBlocked, true);
        }
        const activePanels = pixiPresented && typeof GeneoPixiRenderer?.getActivePanelKeys === 'function'
            ? GeneoPixiRenderer.getActivePanelKeys(scene)
            : null;
        for (const [key, mountedCard] of scene.cards)
        {
            if (scene.nodeById?.get(key)?.type !== 'panel') continue;
            const underlay = Boolean(activePanels && activePanels.has(key));
            if (mountedCard.hasAttribute?.('data-geneo-panel-underlay') !== underlay)
                mountedCard.toggleAttribute?.('data-geneo-panel-underlay', underlay);
        }
        const postPixiDirty = Boolean(typeof GeneoPixiRenderer !== 'undefined'
            && (GeneoPixiRenderer.hasDirtyVisibleViews
                ? GeneoPixiRenderer.hasDirtyVisibleViews(scene, visibleNodes)
                : GeneoPixiRenderer.hasDirtyViews?.(scene)));
        scene.lastPublishedSig = (!scene.pendingCardHydration && !scene.pendingEdgeHydration && !postPixiDirty
            && !draft?.previewDirty && !scene.selectionOnly && !scene.portraitRetry && Boolean(pixiPresented || !pixiPass)
            && (scene.objectGeometryRevision || 0) === geomRev && scene.connectionEntries === preConnEntries)
            ? publishSig
            : null;
        scene.selectionOnly = false;
        // A newly mounted selected overlay may already be under the pointer.
        if ([...geneoChartActionsDemand(scene)].join(',') !== actionDemandKey) scene.frame?.request?.();
        scene.refreshKeyboardProxy?.();
    }
}

// Shows which sockets and family points kept as page elements can take the connection.
// The renderer paints the other cards' sockets from the same answer.
function geneoSyncConnectionTargets(scene)
{
    const active = typeof geneoConnectionTargetsKey === 'function' && geneoConnectionTargetsKey() !== null;
    if (!active && !scene.connectionTargetsShown) return;
    scene.connectionTargetsShown = active;
    const mark = (element, reference) =>
    {
        if (active) element.dataset.geneoTarget = geneoConnectionTargetKind(reference);
        else delete element.dataset.geneoTarget;
    };
    for (const [nodeId, card] of scene.cards)
    {
        for (const port of card.querySelectorAll('.geneo-port'))
        {
            mark(port, { nodeId, port: port.dataset.geneoPort });
            port.classList.toggle('active', port.dataset.geneoTarget === 'source');
        }
    }
    for (const group of scene.paths.values())
    {
        const junction = group.querySelector('.geneo-family-junction');
        if (!junction) continue;
        mark(junction, { familyId: junction.dataset.geneoFamilyJunction, port: 'bottom' });
    }
}

