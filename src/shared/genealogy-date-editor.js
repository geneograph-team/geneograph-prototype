// restoreFocus false: the dialog under the editor is closing, so focus stays where it is.
function closeGenealogyDateEditor({ restoreFocus = true } = {})
{
    clearModalPopup(genealogyDatePopover);
    genealogyDatePopover?.remove();
    genealogyDatePopover = null;
    document.querySelectorAll('[data-genealogy-date-details][aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
    if (genealogyDateOutsideHandler) document.removeEventListener('click', genealogyDateOutsideHandler);
    if (genealogyDateKeyHandler) document.removeEventListener('keydown', genealogyDateKeyHandler, true);
    genealogyDateOutsideHandler = null;
    genealogyDateKeyHandler = null;
    const returnField = genealogyDateReturnFocus?.dataset.genealogyDateDetails;
    const target = genealogyDateReturnFocus?.isConnected ? genealogyDateReturnFocus
        : returnField ? document.querySelector(`[data-genealogy-date-details="${CSS.escape(returnField)}"]`) : null;
    if (restoreFocus) target?.focus({ preventScroll: true });
    genealogyDateReturnFocus = null;
}

function updateGenealogyDateEditorVisibility(popover)
{
    const between = popover.querySelector('[data-editor-type]').value === 'Between';
    popover.querySelector('[data-first-date-label]').hidden = !between;
    popover.querySelector('.genealogy-date-second-date').hidden = !between;
    const firstToggle = popover.querySelector('[data-calendar-toggle=""]');
    const firstLabel = i18nT(between ? 'shared:dates.chooseFromDate' : 'shared:dates.chooseFullDate', {
        defaultValue: between ? 'Choose From date' : 'Choose a full date'
    });
    firstToggle.setAttribute('aria-label', firstLabel);
    firstToggle.title = firstLabel;
    const target = popover.querySelector('[data-grid-target]');
    target.hidden = !between;
    if (!between) target.value = '';
    popover.querySelector('.genealogy-calendar-nav')?.classList.toggle('has-endpoint', between);
}

function genealogyDateAmbiguityHtml(parsed)
{
    if (!parsed?.ambiguity) return '';
    const dayLabel = typeof i18nT === 'function' ? i18nT('shared:dates.day', { defaultValue: 'Day' }) : 'Day';
    const yearLabel = typeof i18nT === 'function' ? i18nT('shared:dates.year', { defaultValue: 'Year' }) : 'Year';
    return `<div class="genealogy-date-choices"><button type="button" class="button secondary" data-date-resolve="day" data-number="${parsed.ambiguity}">${escapeHtml(dayLabel)} ${parsed.ambiguity}</button><button type="button" class="button secondary" data-date-resolve="year" data-number="${parsed.ambiguity}">${escapeHtml(yearLabel)} ${parsed.ambiguity}</button></div>`;
}

function openGenealogyDateEditor(anchor, fieldId)
{
    const root = document.querySelector(`[data-genealogy-date-field="${CSS.escape(fieldId)}"]`);
    if (!root) return;
    closeGenealogyDateEditor();
    genealogyDateReturnFocus = anchor;
    anchor?.setAttribute('aria-expanded', 'true');
    const stored = normalizeGenealogyDateInput(readGenealogyDateModel(root));
    const type = root.querySelector('[data-genealogy-date-type]')?.value || stored.dateType;
    const liveText = root.querySelector('[data-genealogy-date-input]')?.value || '';
    const liveEnd = root.querySelector('[data-genealogy-date-input-to]')?.value || '';
    const live = parseGenealogyDateTextAsType(liveText, type, { calendar: stored.calendar, date2: liveEnd });
    const model = live.valid ? live.value : stored;
    const parts = genealogyDatePartsFromModel(model);
    const firstDraft = parseBaseGenealogyDate(liveText, { calendar: stored.calendar });
    const secondDraft = parseBaseGenealogyDate(liveEnd, { calendar: stored.calendar });
    for (const [suffix, draft] of [['', firstDraft], ['2', secondDraft]])
        if (draft && !draft.invalid) for (const key of ['day', 'month', 'year']) parts[`${key}${suffix}`] = draft[key] ? String(draft[key]).padStart(key === 'year' ? 4 : 2, '0') : '';
    const popover = document.createElement('div');
    popover.className = 'genealogy-date-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', i18nT('shared:dates.dateDetails', { defaultValue: 'Date details' }));
    const componentMonthOptions = selected => `<option value="">${escapeHtml(i18nT('shared:dates.month', { defaultValue: 'Month' }))}</option>${GENEALOGY_MONTHS.map(([value]) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${value} ${escapeHtml(genealogyMonthName(value, i18nLanguage(), { short: true }))}</option>`).join('')}`;
    const row = suffix => `<div class="genealogy-date-parts-row has-calendar-toggle full">${['day', 'month', 'year'].map(part =>
    {
        const id = `dateEditor${part}${suffix}`;
        const partLabel = i18nT(`shared:dates.${part}`, { defaultValue: part === 'day' ? 'Day' : part === 'month' ? 'Month' : 'Year' });
        const partPlaceholder = i18nT(part === 'day' ? 'shared:dates.dayPlaceholder' : 'shared:dates.yearPlaceholder', { defaultValue: part === 'day' ? 'DD' : 'YYYY' });
        return `<div class="field genealogy-date-part-field"><label for="${id}">${escapeHtml(partLabel)}</label>${part === 'month'
            ? `<select id="${id}" data-editor-month${suffix}>${componentMonthOptions(parts[`month${suffix}`])}</select>`
            : `<input id="${id}" data-editor-${part}${suffix} inputmode="${part === 'year' ? 'text' : 'numeric'}" value="${escapeHtml(parts[`${part}${suffix}`])}" placeholder="${escapeHtml(partPlaceholder)}">`}</div>`;
    }).join('')}<button type="button" class="genealogy-calendar-toggle" data-calendar-toggle="${suffix}" aria-label="${escapeHtml(i18nT(suffix ? 'shared:dates.chooseToDate' : 'shared:dates.chooseFromDate', { defaultValue: suffix ? 'Choose To date' : 'Choose From date' }))}" title="${escapeHtml(i18nT(suffix ? 'shared:dates.chooseToDate' : 'shared:dates.chooseFromDate', { defaultValue: suffix ? 'Choose To date' : 'Choose From date' }))}" aria-expanded="false" aria-controls="dateEditorCalendarPanel">${icon.calendar}</button></div>`;
    popover.innerHTML = `<div class="genealogy-date-popover-header"><strong>${escapeHtml(i18nT('shared:dates.dateDetails', { defaultValue: 'Date details' }))}</strong><button class="close-button" type="button" data-genealogy-date-close aria-label="${escapeHtml(i18nT('shared:dates.closeDateDetails', { defaultValue: 'Close date details' }))}">${icon.close}</button></div>
        <div class="genealogy-date-editor-grid"><div class="field genealogy-date-part-field full"><label for="dateEditorSmart">${escapeHtml(i18nT('shared:dates.smartDate', { defaultValue: 'Smart date' }))}</label><input id="dateEditorSmart" data-editor-smart value="${escapeHtml(liveText || formatGenealogyDateLabel(model))}" placeholder="${escapeHtml(i18nT('shared:dates.smartPlaceholder', { defaultValue: 'e.g. 1900, =1900-50' }))}"></div>
        <div class="field genealogy-date-part-field"><label for="dateEditorType">${escapeHtml(i18nT('shared:dates.dateType', { defaultValue: 'Date type' }))}</label><select id="dateEditorType" data-editor-type>${genealogyDateTypeOptions(type)}</select></div>
        <div class="field genealogy-date-part-field"><label for="dateEditorCalendar">${escapeHtml(i18nT('shared:dates.calendar', { defaultValue: 'Calendar' }))}</label><div class="genealogy-calendar-select-row"><select id="dateEditorCalendar" data-editor-calendar>${GENEALOGY_CALENDARS.map(value => `<option value="${value}" ${model.calendar === value ? 'selected' : ''}>${escapeHtml(i18nT(`shared:dates.calendars.${value}`, { defaultValue: value }))}</option>`).join('')}</select><button type="button" class="genealogy-calendar-toggle" data-calendar-convert>${icon.calendarConvert}</button></div></div>
        <div class="genealogy-date-first-date full"><strong data-first-date-label hidden>${escapeHtml(i18nT('shared:dates.from', { defaultValue: 'From' }))}</strong>${row('')}</div><div class="genealogy-date-second-date full" hidden><strong>${escapeHtml(i18nT('shared:dates.to', { defaultValue: 'To' }))}</strong>${row('2')}</div>
        <div class="full genealogy-date-validation" role="status" data-editor-validation></div>
        <div class="full genealogy-calendar" id="dateEditorCalendarPanel" hidden><div data-date-grid></div></div></div>
        <div class="genealogy-date-actions"><button class="button secondary" type="button" data-date-clear>${escapeHtml(i18nT('shared:dates.clear', { defaultValue: 'Clear' }))}</button><button class="button secondary" type="button" data-genealogy-date-close>${escapeHtml(i18nT('common:actions.cancel', { defaultValue: 'Cancel' }))}</button><button class="button primary" type="button" data-genealogy-date-apply>${escapeHtml(i18nT('shared:dates.apply', { defaultValue: 'Apply' }))}</button></div>`;
    document.body.appendChild(popover);
    genealogyDatePopover = popover;
    setModalPopup({ element: popover, ownsKeys: true, close: closeGenealogyDateEditor });
    let last = 'smart';
    const get = name => popover.querySelector(`[data-editor-${name}]`);
    const read = () => ({ calendar: get('calendar').value, ...Object.fromEntries(['day', 'month', 'year', 'day2', 'month2', 'year2'].map(key => [key, get(key).value.trim()])) });
    const fromParts = () => buildGenealogyDateFromParts(get('type').value, read());
    const fromSmart = () => parseGenealogyDateTextAsType(get('smart').value, get('type').value,
        { calendar: get('calendar').value, date2: get('type').value === 'Between' ? dateValueFromParts(get('year2').value, get('month2').value, get('day2').value) : '' });
    let lastParsed = null;
    const syncCalendarButtons = () =>
    {
        const target = popover.querySelector('[data-grid-target]')?.value || '';
        const open = !popover.querySelector('.genealogy-calendar').hidden;
        popover.querySelectorAll('[data-calendar-toggle]').forEach(button =>
            button.setAttribute('aria-expanded', String(open && button.dataset.calendarToggle === target)));
    };
    const show = parsed =>
    {
        lastParsed = parsed;
        const validation = popover.querySelector('[data-editor-validation]');
        validation.innerHTML = parsed.valid ? '' : `${escapeHtml(parsed.message)}${genealogyDateAmbiguityHtml(parsed)}`;
        validation.style.display = parsed.valid ? 'none' : 'block';
        if (parsed.valid)
        {
            if (last === 'smart')
            {
                const next = genealogyDatePartsFromModel(parsed.value);
                for (const [key, value] of Object.entries(next)) get(key).value = value;
                get('type').value = parsed.value.dateType;
            }
            else get('smart').value = formatGenealogyDateLabel(parsed.value);
        }
        updateGenealogyDateEditorVisibility(popover);
        syncCalendarButtons();
        return parsed;
    };
    const applyDate = () =>
    {
        const parsed = show(last === 'smart' ? fromSmart() : fromParts());
        if (!parsed.valid) return;
        applyGenealogyDateToField(fieldId, { ...stored, ...parsed.value });
        closeGenealogyDateEditor();
    };
    get('smart').addEventListener('input', () => { last = 'smart'; show(fromSmart()); });
    const resolveSmartCalculation = () =>
    {
        const raw = get('smart').value.trim();
        const prefix = genealogyQualifierPrefix(raw)?.prefix || '';
        const calculation = calculateGenealogyYear(raw.slice(prefix.length));
        if (!calculation) return;
        if (calculation.valid) get('smart').value = `${prefix}${calculation.year}`;
        last = 'smart';
        show(fromSmart());
    };
    get('smart').addEventListener('blur', resolveSmartCalculation);
    get('smart').addEventListener('keydown', event =>
    {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        resolveSmartCalculation();
        applyDate();
    });
    // Converting keeps the day and switches the calendar; choosing a calendar in the
    // dropdown only relabels the entered parts.
    const convertButton = popover.querySelector('[data-calendar-convert]');
    const otherCalendar = () => get('calendar').value === 'Julian' ? 'Gregorian' : 'Julian';
    const syncConvertButton = () =>
    {
        const label = i18nT(otherCalendar() === 'Julian' ? 'shared:dates.convertToJulian' : 'shared:dates.convertToGregorian');
        convertButton.setAttribute('aria-label', label);
        convertButton.title = label;
    };
    syncConvertButton();
    convertButton.addEventListener('click', () =>
    {
        const from = get('calendar').value, to = otherCalendar(), values = read();
        const endpoints = (get('type').value === 'Between' ? ['', '2'] : [''])
            .filter(suffix => ['year', 'month', 'day'].some(part => values[part + suffix]));
        const converted = endpoints.map(suffix => convertGenealogyDateParts(
            { year: values['year' + suffix], month: values['month' + suffix], day: values['day' + suffix] }, from, to));
        if (!endpoints.length || converted.some(result => !result))
        {
            const validation = popover.querySelector('[data-editor-validation]');
            validation.textContent = i18nT('shared:dates.convertNeedsFullDate');
            validation.style.display = 'block';
            return;
        }
        endpoints.forEach((suffix, index) =>
        {
            const { year, month, day } = converted[index];
            get('year' + suffix).value = String(year).padStart(4, '0');
            get('month' + suffix).value = String(month).padStart(2, '0');
            get('day' + suffix).value = String(day).padStart(2, '0');
        });
        get('calendar').value = to;
        syncConvertButton();
        last = 'parts';
        show(fromParts());
        renderGrid();
    });
    for (const key of ['day', 'month', 'year', 'day2', 'month2', 'year2', 'type', 'calendar'])
        get(key).addEventListener(key.startsWith('month') || ['type', 'calendar'].includes(key) ? 'change' : 'input', () => { last = 'parts'; show(fromParts()); if (key === 'calendar') { syncConvertButton(); renderGrid(); } });
    for (const key of ['year', 'year2'])
    {
        const resolveYearCalculation = () =>
        {
            const calculation = calculateGenealogyYear(get(key).value);
            if (calculation?.valid)
            {
                get(key).value = String(calculation.year);
                last = 'parts'; show(fromParts());
            }
            else if (calculation) { last = 'parts'; show(fromParts()); }
        };
        get(key).addEventListener('blur', resolveYearCalculation);
        get(key).addEventListener('keydown', event =>
        {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            resolveYearCalculation();
            applyDate();
        });
    }
    popover.addEventListener('click', event =>
    {
        const toggle = event.target.closest('[data-calendar-toggle]');
        if (toggle)
        {
            const calendarPanel = popover.querySelector('.genealogy-calendar');
            const target = popover.querySelector('[data-grid-target]');
            const endpoint = get('type').value === 'Between' ? toggle.dataset.calendarToggle : '';
            if (!calendarPanel.hidden && target.value === endpoint) calendarPanel.hidden = true;
            else
            {
                calendarPanel.hidden = false;
                target.value = endpoint;
                focusCalendarDate(endpoint);
            }
            syncCalendarButtons();
        }
        const resolve = event.target.closest('[data-date-resolve]');
        if (resolve)
        {
            if (lastParsed?.endpoint === 2)
            {
                for (const key of ['day2', 'month2', 'year2']) get(key).value = '';
                get(resolve.dataset.dateResolve === 'day' ? 'day2' : 'year2').value = resolve.dataset.number;
                last = 'parts'; show(fromParts());
            }
            else { get('smart').value = genealogyDatePartText(resolve.dataset.dateResolve, resolve.dataset.number); last = 'smart'; show(fromSmart()); }
            get('smart').focus();
        }
        if (event.target.closest('[data-date-clear]'))
        {
            get('smart').value = '';
            last = 'smart'; show(fromSmart());
        }
    });
    popover.querySelectorAll('[data-genealogy-date-close]').forEach(button => button.addEventListener('click', closeGenealogyDateEditor));
    popover.querySelector('[data-genealogy-date-apply]').addEventListener('click', applyDate);
    const today = new Date();
    let gridYear = model.first.year || today.getFullYear(), gridMonth = model.first.month || today.getMonth() + 1;
    const focusCalendarDate = endpoint =>
    {
        gridYear = Number(get(`year${endpoint}`).value) || Number(get('year').value) || today.getFullYear();
        gridMonth = Number(get(`month${endpoint}`).value) || Number(get('month').value) || today.getMonth() + 1;
        renderGrid();
    };
    const shiftMonth = delta =>
    {
        gridMonth += delta;
        while (gridMonth < 1) { gridMonth += 12; gridYear--; }
        while (gridMonth > 12) { gridMonth -= 12; gridYear++; }
        gridYear = Math.max(1, Math.min(9999, gridYear));
    };
    const renderGrid = focusDay =>
    {
        const grid = popover.querySelector('[data-date-grid]'), calendar = get('calendar').value;
        const selectedEndpoint = grid.querySelector('[data-grid-target]')?.value || '';
        const first = ((genealogyDayNumber(gridYear, gridMonth, 1, calendar) % 7) + 7) % 7;
        const names = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(day => i18nT(`shared:dates.weekdaysShort.${day}`));
        grid.innerHTML = `<div class="field genealogy-calendar-nav"><select data-grid-target aria-label="${escapeHtml(i18nT('shared:dates.date', { defaultValue: 'Date' }))}"><option value="">${escapeHtml(i18nT('shared:dates.from', { defaultValue: 'From' }))}</option><option value="2" ${selectedEndpoint === '2' ? 'selected' : ''}>${escapeHtml(i18nT('shared:dates.to', { defaultValue: 'To' }))}</option></select><button type="button" class="icon-button" data-grid-month="-1" aria-label="${escapeHtml(i18nT('shared:dates.previousMonth', { defaultValue: 'Previous month' }))}">${icon.chevron}</button><select data-grid-month-select aria-label="${escapeHtml(i18nT('shared:dates.month', { defaultValue: 'Month' }))}">${genealogyMonthOptions(gridMonth)}</select><input data-grid-year inputmode="numeric" aria-label="${escapeHtml(i18nT('shared:dates.year', { defaultValue: 'Year' }))}" value="${gridYear}"><button type="button" class="icon-button" data-grid-month="1" aria-label="${escapeHtml(i18nT('shared:dates.nextMonth', { defaultValue: 'Next month' }))}">${icon.chevron}</button></div><div class="genealogy-calendar-days" role="grid" aria-label="${escapeHtml(dateLabelFromParts(gridYear, gridMonth, '', i18nLanguage()))}">${names.map(name => `<span role="columnheader">${name}</span>`).join('')}${'<span aria-hidden="true"></span>'.repeat(first)}${Array.from({ length: genealogyMonthDays(gridYear, gridMonth, calendar) }, (_, index) => index + 1).map(day => `<button type="button" role="gridcell" tabindex="${day === (focusDay || 1) ? 0 : -1}" data-grid-day="${day}" aria-label="${escapeHtml(dateLabelFromParts(gridYear, gridMonth, day, i18nLanguage()))}">${day}</button>`).join('')}</div>`;
        updateGenealogyDateEditorVisibility(popover);
        syncCalendarButtons();
        if (focusDay) grid.querySelector(`[data-grid-day="${focusDay}"]`)?.focus();
    };
    popover.querySelector('[data-date-grid]').addEventListener('change', event =>
    {
        if (event.target.hasAttribute('data-grid-target')) { focusCalendarDate(event.target.value); return; }
        if (event.target.hasAttribute('data-grid-year'))
        {
            const year = Number(event.target.value);
            if (!Number.isInteger(year) || year < 1 || year > 9999) return;
            gridYear = year;
        }
        if (event.target.hasAttribute('data-grid-month-select')) gridMonth = Number(event.target.value) || gridMonth;
        renderGrid();
    });
    popover.querySelector('[data-date-grid]').addEventListener('click', event =>
    {
        const shift = event.target.closest('[data-grid-month]');
        if (shift) { shiftMonth(Number(shift.dataset.gridMonth)); renderGrid(); }
        const day = event.target.closest('[data-grid-day]');
        if (!day) return;
        const suffix = popover.querySelector('[data-grid-target]').value;
        get(`day${suffix}`).value = day.dataset.gridDay;
        get(`month${suffix}`).value = String(gridMonth).padStart(2, '0');
        get(`year${suffix}`).value = String(gridYear).padStart(4, '0');
        last = 'parts'; show(fromParts());
    });
    popover.querySelector('[data-date-grid]').addEventListener('keydown', event =>
    {
        const button = event.target.closest('[data-grid-day]');
        if (!button) return;
        let day = Number(button.dataset.gridDay);
        const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
        if (delta) day += delta;
        else if (event.key === 'Home') day -= ((genealogyDayNumber(gridYear, gridMonth, day, get('calendar').value) % 7) + 7) % 7;
        else if (event.key === 'End') day += 6 - ((genealogyDayNumber(gridYear, gridMonth, day, get('calendar').value) % 7) + 7) % 7;
        else if (['PageUp', 'PageDown'].includes(event.key)) { shiftMonth((event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1)); day = Math.min(day, genealogyMonthDays(gridYear, gridMonth, get('calendar').value)); }
        else return;
        event.preventDefault();
        while (day < 1) { shiftMonth(-1); day += genealogyMonthDays(gridYear, gridMonth, get('calendar').value); }
        while (day > genealogyMonthDays(gridYear, gridMonth, get('calendar').value)) { day -= genealogyMonthDays(gridYear, gridMonth, get('calendar').value); shiftMonth(1); }
        renderGrid(day);
    });
    renderGrid();
    updateGenealogyDateEditorVisibility(popover);
    show(last === 'smart' ? fromSmart() : fromParts());
    genealogyDateOutsideHandler = event => { if (!event.composedPath().includes(popover) && !event.composedPath().includes(anchor)) closeGenealogyDateEditor(); };
    genealogyDateKeyHandler = event =>
    {
        if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeGenealogyDateEditor(); }
        if (event.key === 'Tab')
        {
            const focusable = [...popover.querySelectorAll('button, input, select, summary')].filter(element => element.getClientRects().length && !element.disabled && element.tabIndex >= 0);
            const first = focusable[0], last = focusable.at(-1);
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
    };
    setTimeout(() => { if (genealogyDatePopover === popover) document.addEventListener('click', genealogyDateOutsideHandler); }, 0);
    document.addEventListener('keydown', genealogyDateKeyHandler, true);
    get('smart').focus({ preventScroll: true });
}
