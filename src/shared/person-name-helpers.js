// ---------- Name prefix / suffix (shared) ----------
function normalizeNameSegment(value)
{
    return String(value == null ? '' : value).trim();
}

// A generated father placeholder (explicit meta role, no recorded name), never
// inferred from name text.
function isUnnamedFatherPlaceholder(person)
{
    const n = person?.names || {};
    return person?.meta?.placeholderRole === 'father'
        && ![n.prefix, n.first, n.middle, n.last, n.suffix].some(value => normalizeNameSegment(value));
}

// Composes resolved name segments by display policy: 'full' is prefix, given,
// middle, surname and suffix, with an optional distinct maiden surname in
// parentheses after the surname; 'card' is given and surname; 'sort' is
// surname, given and middle. Callers resolve the segments (canonical or
// display) first, so every module shares one composition.
function composePersonDisplayName(names, { policy = 'full', maiden = '' } = {})
{
    const part = key => normalizeNameSegment(names?.[key]).replace(/\s+/g, ' ');
    const core = (policy === 'card' ? [part('first'), part('last')]
        : policy === 'sort' ? [part('last'), part('first'), part('middle')]
        : [part('first'), part('middle'), part('last')]).filter(Boolean).join(' ');
    if (policy !== 'full') return core;
    const maidenText = normalizeNameSegment(maiden).replace(/\s+/g, ' ');
    return [part('prefix'), core && maidenText ? `${core} (${maidenText})` : core, part('suffix')]
        .filter(Boolean).join(' ');
}

// Canonical (language-independent) full name; used for search and scan text.
function formatPersonFullName(person)
{
    if (isUnnamedFatherPlaceholder(person))
        return 'Unknown father';
    return composePersonDisplayName(person?.names);
}

// Canonical record label: scan text, sorting and views not yet on the i18next
// catalog. Display surfaces use peopleDisplayPersonName instead.
function personRecordLabel(person, fallback = '')
{
    return formatPersonFullName(person) || normalizeNameSegment(person?.name) || fallback;
}

function getPersonDisplayName(personId)
{
    return personRecordLabel(getPerson(personId), 'Unknown');
}

// Shared interactive person search. Callers retain project/eligibility, ordering and limits.
function normalizePersonSearch(value)
{
    return String(value ?? '').normalize('NFKD').replace(/\p{Diacritic}/gu, '')
        .toLowerCase().trim().replace(/\s+/g, ' ');
}

function personSearchTokens(query)
{
    return normalizePersonSearch(query).split(' ').filter(Boolean);
}

function personSearchHaystack(person, additional = [], { localizeSample = true, places = true } = {})
{
    const names = person?.names || {};
    const fields = [formatPersonFullName(person), person?.name, names.display,
        names.prefix, names.first, names.middle, names.last, names.maiden, names.suffix,
        person?.profile?.alternativeNames, ...additional].filter(value => typeof value === 'string' || typeof value === 'number');
    const localized = [];
    if (localizeSample && person)
    {
        // Each unchanged sample name segment contributes its own alias, so an edited
        // first name keeps the localized surname searchable (and vice versa).
        for (const seg of ['prefix', 'first', 'middle', 'last', 'maiden', 'suffix', 'display'])
        {
            if (names[seg]) localized.push(localizedBuiltInSampleField('person', person, `names.${seg}`, { projectId: person.projectId }));
        }
        localized.push(localizedBuiltInSampleField('person', person, 'fullName', { projectId: person.projectId }));
        if (isUnnamedFatherPlaceholder(person)) localized.push(peopleText('editor.unknownFather'));
        if (places)
        {
            for (const placeId of [person.birth?.placeId, person.death?.placeId])
                localized.push(localizedBuiltInSamplePlaceAlias(placeId, person.projectId));
        }
    }
    const raw = new Set(fields.map(value => String(value)));
    return normalizePersonSearch([...raw, ...localized.filter(value => value && !raw.has(value))].join(' '));
}

function personSearchMatches(tokens, haystack)
{
    return tokens.every(token => haystack.includes(token));
}

// Initials of the displayed name, so an unchanged sample name in Russian gives
// Cyrillic initials while authored names use their stored letters.
function formatPersonInitials(person)
{
    const f = normalizeNameSegment(peopleDisplayPersonSegment(person, 'first'));
    const l = normalizeNameSegment(peopleDisplayPersonSegment(person, 'last'));
    const initials = `${f[0] || ''}${l[0] || ''}`.toUpperCase();
    return initials || (person?.meta?.placeholderRole === 'father' ? '?' : '??');
}

function clearNamedPersonPlaceholderRole(person)
{
    if (!person || !person.names) return person;

    if (person.meta?.placeholderRole === 'father'
        && [person.names.prefix, person.names.first, person.names.middle, person.names.last,
            person.names.suffix].some(value => normalizeNameSegment(value)))
        delete person.meta.placeholderRole;


    return person;
}

// Suggested titles and suffixes in the interface language; a chosen one is stored as shown.
// Generation numerals and PhD are written the same way in every language.
function nameAffixSuggestionList(kind)
{
    return kind === 'prefix'
        ? [i18nT('shared:nameAffixes.doctor'), i18nT('shared:nameAffixes.professor'), i18nT('shared:nameAffixes.reverend'),
            i18nT('shared:nameAffixes.sir'), i18nT('shared:nameAffixes.lady'), i18nT('shared:nameAffixes.captain')]
        : [i18nT('shared:nameAffixes.junior'), i18nT('shared:nameAffixes.senior'), 'II', 'III', 'IV', 'PhD'];
}

function renderNameAffixCombobox({ id, label, value = '', displayValue = undefined, kind = 'prefix', className = 'full', inputAttrs = '' } = {})
{
    const listId = `${id}List`;
    const placeholder = kind === 'prefix'
        ? i18nT('shared:nameAffixes.prefixPlaceholder')
        : i18nT('shared:nameAffixes.suffixPlaceholder');
    const renderedValue = String(displayValue ?? value ?? '');
    return `<div class="field ${escapeHtml(className)} place-combobox-field name-affix-combobox-field" data-name-affix-combobox data-name-affix-kind="${escapeHtml(kind)}">
        <label for="${escapeHtml(id)}">${escapeHtml(label)}</label>
        <div class="place-combobox-shell">
          <input
            id="${escapeHtml(id)}"
            value="${escapeHtml(renderedValue)}"
            placeholder="${escapeHtml(placeholder)}"
            data-user-content
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="false"
            aria-controls="${escapeHtml(listId)}"
            autocomplete="off"
            data-name-affix-input
            ${inputAttrs}>
          <div class="place-combobox-list" id="${escapeHtml(listId)}" role="listbox" hidden></div>
        </div>
      </div>`;
}

function bindNameAffixComboboxes(root = document)
{
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll('[data-name-affix-combobox]').forEach(field =>
    {
        if (field.dataset.nameAffixBound) return;
        field.dataset.nameAffixBound = 'true';
        const input = field.querySelector('[data-name-affix-input]');
        const list = field.querySelector('.place-combobox-list');
        if (!input || !list) return;
        const kind = field.dataset.nameAffixKind === 'suffix' ? 'suffix' : 'prefix';
        let activeIndex = -1;
        let currentOptions = [];
        let openBeforePointer = null;

        function buildOptions(query)
        {
            const q = (query || '').trim().toLowerCase();
            const suggestions = nameAffixSuggestionList(kind);
            if (!q) return suggestions;
            return suggestions.filter(s => s.toLowerCase().includes(q));
        }

        function renderList()
        {
            if (!currentOptions.length)
            {
                list.hidden = true;
                list.innerHTML = '';
                input.setAttribute('aria-expanded', 'false');
                input.removeAttribute('aria-activedescendant');
                return;
            }
            list.innerHTML = currentOptions.map((opt, i) =>
            {
                const active = i === activeIndex ? ' active' : '';
                const optId = `${input.id}-opt-${i}`;
                return `<div class="place-combobox-option${active}" role="option" id="${escapeHtml(optId)}" aria-selected="${i === activeIndex ? 'true' : 'false'}" data-name-affix-opt="${i}">
              <div class="place-combobox-copy"><strong data-user-content>${escapeHtml(opt)}</strong></div>
            </div>`;
            }).join('');
            list.hidden = false;
            input.setAttribute('aria-expanded', 'true');
            if (activeIndex >= 0)
            {
                input.setAttribute('aria-activedescendant', `${input.id}-opt-${activeIndex}`);
            }
            else
            {
                input.removeAttribute('aria-activedescendant');
            }
        }

        function refresh()
        {
            currentOptions = buildOptions(input.value);
            activeIndex = currentOptions.length ? 0 : -1;
            renderList();
        }

        function close()
        {
            list.hidden = true;
            list.innerHTML = '';
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
            activeIndex = -1;
            currentOptions = [];
        }

        function chooseOption(value)
        {
            if (value == null) return;
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            close();
        }

        input.addEventListener('focus', refresh);
        input.addEventListener('pointerdown', () =>
        {
            openBeforePointer = !list.hidden;
        });
        input.addEventListener('click', () =>
        {
            const wasOpen = openBeforePointer;
            openBeforePointer = null;
            if (wasOpen === true) close();
            else if (list.hidden) refresh();
        });
        input.addEventListener('input', refresh);
        input.addEventListener('keydown', event =>
        {
            if (list.hidden && (event.key === 'ArrowDown' || event.key === 'ArrowUp'))
            {
                refresh();
                event.preventDefault();
                return;
            }
            if (event.key === 'ArrowDown')
            {
                event.preventDefault();
                if (!currentOptions.length) return;
                activeIndex = (activeIndex + 1) % currentOptions.length;
                renderList();
            }
            else if (event.key === 'ArrowUp')
            {
                event.preventDefault();
                if (!currentOptions.length) return;
                activeIndex = (activeIndex - 1 + currentOptions.length) % currentOptions.length;
                renderList();
            }
            else if (event.key === 'Home' && !list.hidden)
            {
                event.preventDefault();
                activeIndex = 0;
                renderList();
            }
            else if (event.key === 'End' && !list.hidden)
            {
                event.preventDefault();
                activeIndex = currentOptions.length - 1;
                renderList();
            }
            else if (event.key === 'Enter')
            {
                if (!list.hidden && activeIndex >= 0)
                {
                    event.preventDefault();
                    chooseOption(currentOptions[activeIndex]);
                }
            }
            else if (event.key === 'Escape')
            {
                if (!list.hidden)
                {
                    event.preventDefault();
                    close();
                }
            }
            else if (event.key === 'Tab')
            {
                close();
            }
        });
        input.addEventListener('blur', () => setTimeout(close, 120));
        list.addEventListener('mousedown', event =>
        {
            const opt = event.target.closest('[data-name-affix-opt]');
            if (!opt) return;
            event.preventDefault();
            const idx = Number(opt.dataset.nameAffixOpt);
            chooseOption(currentOptions[idx]);
        });
    });
}
// ---------- end name affix ----------

// People namespace lookup. English text lives only in locales/en/people.json;
// callers with dynamic keys pass an explicit { defaultValue }.
function peopleText(key, options = undefined)
{
    return String(i18nT(`people:${key}`, options));
}

// Grammatical gender for a person's words, such as "Умер" or "Умерла"; unknown keeps the neutral form.
function personGenderContext(gender)
{
    return ['male', 'female'].includes(gender) ? { context: gender } : {};
}

// Living, Deceased or Unknown as words for a person of that gender; '' for any other value.
function personLivingStatusText(status, gender)
{
    const key = { Living: 'living', Deceased: 'deceased', Unknown: 'unknown' }[status];
    return key ? peopleText(`common.${key}`, personGenderContext(gender)) : '';
}

function peopleDisplayPersonSegment(person, segment, rawValue = null)
{
    const raw = String(rawValue ?? person?.names?.[segment] ?? '');
    return raw && person
        ? localizedBuiltInSampleField('person', person, `names.${segment}`, { projectId: person.projectId, currentValue: raw })
        : raw;
}

// Interface label for a person with no recorded name, in the current language and
// worded by the person's gender. Never stored: records keep empty name segments.
function unknownPersonName(person)
{
    if (isUnnamedFatherPlaceholder(person)) return peopleText('editor.unknownFather');
    const gender = String(person?.gender || '').toLowerCase();
    return peopleText(`common.unknownName.${['male', 'female'].includes(gender) ? gender : 'neutral'}`);
}

// Display name for a person record: unchanged built-in sample name segments are
// localized one by one; authored segments stay verbatim. `policy` selects the
// composition (see composePersonDisplayName). A person with no recorded name
// shows unknownPersonName.
function peopleDisplayPersonName(person, { policy = 'full' } = {})
{
    if (!person) return '';
    if (isUnnamedFatherPlaceholder(person)) return unknownPersonName(person);
    const names = person.names || {};
    const displayNames = {};
    for (const seg of ['prefix', 'first', 'middle', 'last', 'suffix'])
        displayNames[seg] = peopleDisplayPersonSegment(person, seg, names[seg] || '');
    return composePersonDisplayName(displayNames, { policy }) || unknownPersonName(person);
}

// Display text for a place reference: the linked place record when present,
// otherwise the owner's identity-checked free-text field.
function peopleDisplayPlaceEvent(ownerKind, ownerRecord, fieldPath, placeId = '', rawText = '')
{
    const place = placeId ? getPlace(placeId) : null;
    if (place) return placeLocalizedDisplayText(place);
    const raw = String(rawText || '');
    if (raw && ownerRecord && fieldPath)
        return localizedBuiltInSampleField(ownerKind, ownerRecord, fieldPath, { projectId: ownerRecord.projectId, currentValue: raw });
    return raw;
}

// Displayed birth or death place of a person: the linked place through its
// display owner, otherwise the free text through the person's provenance.
function personEventPlaceDisplay(person, eventKey)
{
    const event = person?.[eventKey];
    return cleanEditFieldValue(peopleDisplayPlaceEvent('person', person, `${eventKey}.placeText`, event?.placeId, event?.placeText));
}

// One participant wording for event rows (#700): the People/Tree timeline, the Add events picker,
// Notes linked events and the Places inspector. Childbirth shows the child's name alone, since the
// title already names the relationship; any other event lists the other participants. Rows show
// the names after a small people icon with no prefix (founder decision, #700), because Russian
// cannot inflect authored names after «С». Missing, deleted and other-project people are skipped;
// callers keep their own fallback text when no participant remains.
function eventParticipantPeople(event, personId, resolvePerson = getPerson)
{
    const ids = [...(Array.isArray(event?.personIds) ? event.personIds : []),
        ...(Array.isArray(event?.relatedPersonIds) ? event.relatedPersonIds : [])];
    return [...new Set(ids)]
        .filter(id => id && id !== personId)
        .map(id => resolvePerson(id))
        .filter(person => person && !person.deleted && (!event.projectId || !person.projectId || person.projectId === event.projectId));
}

function eventParticipantLabel(event, personId, { resolvePerson = getPerson, compact = false } = {})
{
    const name = person => peopleDisplayPersonName(person);
    if (event?.type === 'childBirth')
    {
        const childIds = new Set(event.relatedPersonIds || []);
        const child = eventParticipantPeople(event, personId, resolvePerson).find(person => childIds.has(person.id));
        return child ? name(child) : '';
    }
    const people = eventParticipantPeople(event, personId, resolvePerson);
    if (!people.length) return '';
    if (compact && people.length > 1)
        return i18nT('shared:eventParticipants.more', { name: name(people[0]), count: people.length - 1 });
    return new Intl.ListFormat(i18nLanguage(), { type: 'conjunction' }).format(people.map(name));
}

function renderEventParticipants(label)
{
    if (!label) return '';
    const iconLabel = escapeHtml(i18nT('shared:eventParticipants.iconLabel'));
    return `<span class="event-participants"><span class="event-participants-icon" role="img" aria-label="${iconLabel}" title="${iconLabel}">${icon.people}</span><span class="event-participants-names" data-user-content>${escapeHtml(label)}</span></span>`;
}
