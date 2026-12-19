// Shared rules for deciding whether two person records may be the same person.
// Add person possible matches, Review Center duplicates and the board → Family
// Tree review all compare names, dates, places, gender and living status here;
// each feature only decides how much evidence it needs. Pure: no DOM, no state.
const PersonIdentity = (() =>
{
    const YEAR_TOLERANCE = 5;
    const TOLERANCE_DAYS = 1826;
    // The longest life two records of one person can describe, as in the
    // unusually long lifespan finding.
    const LIFESPAN_DAYS = 110 * 365.25;
    // Suffixes that tell a person apart from a namesake relative.
    const SENIORITY = /^(?:мл|мол|ст|младш\p{L}*|старш\p{L}*|молодш\p{L}*|jr|sr|junior|senior|i{1,3}|iv)$/u;
    const PLACEHOLDERS = new Set(['unknown', 'unnamed', 'unknown father', 'unknown mother',
        'неизвестно', 'неизвестный', 'неизвестная']);
    // Grades from strongest to weakest. A later given name is a middle name
    // typed as the first name; a prefix is a name still being typed.
    const GRADE = Object.freeze({ exact: 4, near: 3, later: 2, prefix: 1, none: 0 });
    const NAME_POINTS = Object.freeze({ exact: 24, near: 15, later: 10, prefix: 6 });
    const SCORE = Object.freeze({
        unmatchedSurname: -4,
        birth: { 'same-day': 12, compatible: 3 },
        death: { 'same-day': 10, compatible: 2 },
        birthPlace: 10,
        deathPlace: 9,
        family: 10,
        yearGapPerYear: -2,
        livingMismatch: -15
    });

    // Accents are folded (Zoë = Zoe, Фёдор = Федор); й keeps its breve.
    // Keys are remembered because duplicate scans compare the same names often.
    const keyCache = new Map();
    function nameKey(value)
    {
        const text = String(value ?? '');
        let key = keyCache.get(text);
        if (key !== undefined) return key;
        key = text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
            .replace(/[^\u0000-\u007f]/g, letter => letter === 'й' ? letter
                : letter.normalize('NFD').replace(/\p{M}/gu, ''));
        if (keyCache.size >= 50000) keyCache.clear();
        keyCache.set(text, key);
        return key;
    }

    function meaningfulName(value)
    {
        const key = nameKey(value);
        return key.length >= 2 && !PLACEHOLDERS.has(key);
    }

    function words(value)
    {
        return nameKey(value).split(' ').filter(Boolean);
    }

    function editDistance(left, right, max)
    {
        if (Math.abs(left.length - right.length) > max) return max + 1;
        let row = Array.from({ length: right.length + 1 }, (_, i) => i);
        for (let i = 1; i <= left.length; i += 1)
        {
            const next = [i];
            let smallest = i;
            for (let j = 1; j <= right.length; j += 1)
            {
                next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
                smallest = Math.min(smallest, next[j]);
            }
            if (smallest > max) return max + 1;
            row = next;
        }
        return row[right.length];
    }

    // Exact, or a small spelling difference: one edit for names of 4 or 5
    // letters, two from 6. A prefix of 3+ letters counts only when asked for.
    function gradeName(typed, stored, { prefix = false } = {})
    {
        if (!meaningfulName(typed) || !meaningfulName(stored)) return 'none';
        const a = nameKey(typed), b = nameKey(stored);
        if (a === b) return 'exact';
        const shorter = Math.min(a.length, b.length);
        const limit = shorter >= 6 ? 2 : shorter >= 4 ? 1 : 0;
        if (limit && Math.max(a.length, b.length) <= 48 && editDistance(a, b, limit) <= limit) return 'near';
        return prefix && a.length >= 3 && b.startsWith(a) ? 'prefix' : 'none';
    }

    function best(grades)
    {
        return grades.reduce((top, grade) => GRADE[grade] > GRADE[top] ? grade : top, 'none');
    }

    function bestGrade(typed, values, options)
    {
        return best(values.map(value => gradeName(typed, value, options)));
    }

    function alternativeNames(value)
    {
        return String(value || '').split(/[;|\n]+/).map(part =>
            nameKey(part).split(/[\s,()]+/).filter(meaningfulName)).filter(parts => parts.length);
    }

    // The names of a person, by part: given names, later given names and
    // surnames (last and maiden are interchangeable). `shown` holds the name
    // as displayed in the current language, which differs for translated
    // sample people and is the only way names in two scripts match.
    function nameSets(person, shown = {})
    {
        const names = person?.names || {};
        const aliases = alternativeNames(person?.profile?.alternativeNames);
        const unique = values => [...new Set(values.filter(meaningfulName))];
        // The rest of a compound first name, such as Felix in a stored first
        // name "Oliver Felix", is also a later given name.
        const firstRemainders = [names.first, shown.first].map(value => words(value).slice(1).join(' '));
        return {
            first: unique([names.first, shown.first, ...aliases.map(parts => parts[0])]),
            middle: unique([names.middle, shown.middle, ...firstRemainders,
                ...aliases.filter(parts => parts.length > 2).flatMap(parts => parts.slice(1, -1))]),
            surname: unique([names.last, names.maiden, shown.last, shown.maiden,
                ...aliases.filter(parts => parts.length >= 2).map(parts => parts.at(-1))])
        };
    }

    // A typed first name against a person's names. The typed field can hold a
    // whole given name, such as "Oliver Felix", or one still being typed, such
    // as "Oliver Fe". Its first word is compared with the first word of each
    // stored first name: exact when that word matches exactly and the rest
    // begins the stored middle name or the rest of a compound first name. Any
    // other rest keeps the match, but not as exact. A typed later given name
    // ("Felix" for Oliver Felix) grades as later, unless the typed middle name
    // already matches it.
    function gradeFirstName(typed, sets, typedMiddle = '', { prefix = false } = {})
    {
        const whole = bestGrade(typed, sets.first);
        if (whole === 'exact') return whole;
        const typedWords = words(typed);
        const rest = typedWords.length > 1 ? typedWords.slice(1).join(' ') : '';
        const begins = value => Boolean(rest) && nameKey(value).startsWith(rest);
        let grade = whole;
        for (const value of sets.first)
        {
            const stored = words(value);
            if (typedWords.length < 2 && stored.length < 2) continue;
            const first = gradeName(typedWords[0], stored[0]);
            if (first === 'none') continue;
            const continues = stored.length > 1 ? begins(stored.slice(1).join(' ')) : sets.middle.some(begins);
            grade = best([grade, first === 'exact' && continues ? 'exact' : 'near']);
        }
        if (grade !== 'none') return grade;
        const later = sets.middle.some(value => [value, ...words(value)].some(part => gradeName(typed, part) !== 'none'))
            && !sets.middle.some(value => gradeName(typedMiddle, value) !== 'none');
        if (later) return 'later';
        return prefix ? bestGrade(typed, sets.first, { prefix }) : 'none';
    }

    function dayNumber(year, month, day, calendar)
    {
        const a = Math.floor((14 - month) / 12);
        const y = year + 4800 - a;
        const m = month + 12 * a - 3;
        return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4)
            + (calendar === 'Julian' ? -32083 : -Math.floor(y / 100) + Math.floor(y / 400) - 32045);
    }

    function partDays(parts, calendar)
    {
        const { year, month, day } = parts || {};
        if (!year) return null;
        if (month && day) return { min: dayNumber(year, month, day, calendar), max: dayNumber(year, month, day, calendar) };
        if (month) return { min: dayNumber(year, month, 1, calendar),
            max: dayNumber(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1, calendar) - 1 };
        return { min: dayNumber(year, 1, 1, calendar), max: dayNumber(year + 1, 1, 1, calendar) - 1 };
    }

    function dateType(event)
    {
        return event?.dateType || 'Exact date';
    }

    function dateDays(event)
    {
        const calendar = event.calendar || 'Gregorian';
        const first = partDays(event.first, calendar);
        const type = dateType(event);
        if (type === 'Before') return first && { min: -Infinity, max: first.max };
        if (type === 'After') return first && { min: first.min, max: Infinity };
        if (type === 'Between')
        {
            const second = partDays(event.second, calendar);
            return first || second ? { min: first?.min ?? -Infinity, max: second?.max ?? first.max } : null;
        }
        if (type === 'About / Circa')
            return first && { min: first.min - YEAR_TOLERANCE * 365, max: first.max + YEAR_TOLERANCE * 365 };
        return first;
    }

    // same-day: both exact dates name the same civil day (or the same day and
    // month when a year is missing). compatible: the dates can be the same and
    // no recorded part differs. close: within five years. conflict: further
    // apart. unknown: either side has no date. A missing part is never a conflict.
    function compareDates(left, right)
    {
        if (left?.state !== 'known' || right?.state !== 'known') return { grade: 'unknown', yearGap: null };
        const a = left.first || {}, b = right.first || {};
        const yearGap = a.year && b.year ? Math.abs(a.year - b.year) : null;
        const exact = dateType(left) === 'Exact date' && dateType(right) === 'Exact date';
        const sameCalendar = (left.calendar || 'Gregorian') === (right.calendar || 'Gregorian');
        if (exact && a.month && a.day && b.month && b.day)
        {
            const same = a.year && b.year
                ? dayNumber(a.year, a.month, a.day, left.calendar) === dayNumber(b.year, b.month, b.day, right.calendar)
                : sameCalendar && a.month === b.month && a.day === b.day;
            if (same) return { grade: 'same-day', yearGap };
        }
        const leftDays = dateDays(left), rightDays = dateDays(right);
        if (!leftDays || !rightDays) return { grade: 'unknown', yearGap };
        const gap = Math.max(0, leftDays.min - rightDays.max, rightDays.min - leftDays.max);
        const partsDiffer = exact && sameCalendar
            && ['year', 'month', 'day'].some(key => a[key] && b[key] && a[key] !== b[key]);
        if (gap === 0 && !partsDiffer) return { grade: 'compatible', yearGap };
        return { grade: gap > TOLERANCE_DAYS ? 'conflict' : 'close', yearGap };
    }

    function agrees(grade)
    {
        return grade === 'same-day' || grade === 'compatible';
    }

    function placeNames(place)
    {
        return [place?.name, ...(place?.alternativeNames || [])].map(nameKey).filter(Boolean);
    }

    function placeTexts(event, places)
    {
        const record = event?.placeId ? places.get(event.placeId) : null;
        return [...new Set([event?.placeText, ...(record ? [record.name, ...(record.alternativeNames || [])] : [])]
            .flatMap(value => value ? [nameKey(value), nameKey(String(value).split(',')[0])] : []).filter(Boolean))];
    }

    // Two saved Places agree when they are the same record or share a full
    // name; unlinked text also agrees with a locality ("Pawford" and
    // "Pawford, England").
    function placesAgree(left, right, places = new Map())
    {
        if (left?.placeId && right?.placeId)
        {
            if (left.placeId === right.placeId) return true;
            const other = new Set(placeNames(places.get(right.placeId)));
            return placeNames(places.get(left.placeId)).some(name => other.has(name));
        }
        const rightTexts = placeTexts(right, places);
        return placeTexts(left, places).some(value => rightTexts.includes(value));
    }

    function genderConflict(left, right)
    {
        const a = String(left || '').toLowerCase(), b = String(right || '').toLowerCase();
        return ['male', 'female'].includes(a) && ['male', 'female'].includes(b) && a !== b;
    }

    // Living status is often missing or out of date, so a mismatch only
    // lowers a ranking, except where a link is made automatically.
    function livingMismatch(left, right)
    {
        const pair = [String(left || '').toLowerCase(), String(right || '').toLowerCase()].sort().join('|');
        return pair === 'deceased|living';
    }

    // Possible matches in the Add person window. `draft` holds the typed
    // names, birth and death, and optionally gender and living status;
    // `entry` is a prepared person ({ person, names: nameSets(), birth,
    // death }). Shows a person when two name parts match, at least one of
    // them exactly or nearly, or one name part plus two of a same-day date,
    // a place and a family link. Returns null to hide the person.
    function matchDraft(entry, draft, context = {})
    {
        const places = context.places || new Map();
        const person = entry.person;
        if (genderConflict(draft.gender, person.gender)) return null;
        const birth = compareDates(draft.birth, entry.birth ?? person.birth);
        const death = compareDates(draft.death, entry.death ?? person.death);
        if (birth.grade === 'conflict' || death.grade === 'conflict') return null;

        let score = 0, matched = 0, complete = 0;
        const counted = new Set();
        const reasons = [];
        const typed = draft.names || {};
        for (const [field, grade] of [
            ['first', meaningfulName(typed.first) ? gradeFirstName(typed.first, entry.names, typed.middle, { prefix: true }) : 'none'],
            ['middle', bestGrade(typed.middle, entry.names.middle, { prefix: true })],
            ['last', bestGrade(typed.last, entry.names.surname, { prefix: true })],
            ['maiden', bestGrade(typed.maiden, entry.names.surname, { prefix: true })]
        ])
        {
            if (!meaningfulName(typed[field])) continue;
            // One typed value matches once, even when typed into two fields.
            if (grade !== 'none' && !counted.has(nameKey(typed[field])))
            {
                counted.add(nameKey(typed[field]));
                matched += 1;
                if (grade === 'exact' || grade === 'near') complete += 1;
                score += NAME_POINTS[grade];
                reasons.push({ kind: 'name', field, exact: grade === 'exact' });
            }
            else if (grade === 'none' && field === 'last' && meaningfulName(person.names?.last)) score += SCORE.unmatchedSurname;
        }
        if (!complete) return null;

        const birthPlace = placesAgree(draft.birth, entry.birth ?? person.birth, places);
        const deathPlace = placesAgree(draft.death, entry.death ?? person.death, places);
        const related = context.relationships?.get(entry.id ?? person.id);
        const inverse = { parent: 'child', child: 'parent', partner: 'partner', sibling: 'sibling' };
        const family = Boolean(context.anchorPersonId && context.relationshipType
            && related?.[inverse[context.relationshipType]]?.has(context.anchorPersonId));
        const corroboration = Number(birth.grade === 'same-day' || death.grade === 'same-day')
            + Number(birthPlace || deathPlace) + Number(family);
        if (matched < 2 && corroboration < 2) return null;

        if (agrees(birth.grade)) { score += SCORE.birth[birth.grade]; reasons.push({ kind: 'date', field: 'birth' }); }
        if (agrees(death.grade)) { score += SCORE.death[death.grade]; reasons.push({ kind: 'date', field: 'death' }); }
        if (birthPlace) { score += SCORE.birthPlace; reasons.push({ kind: 'place', field: 'birth' }); }
        if (deathPlace) { score += SCORE.deathPlace; reasons.push({ kind: 'place', field: 'death' }); }
        if (family) { score += SCORE.family; reasons.push({ kind: 'family' }); }
        for (const { yearGap } of [birth, death])
            if (yearGap) score += Math.min(yearGap, YEAR_TOLERANCE) * SCORE.yearGapPerYear;
        if (livingMismatch(draft.livingStatus, person.livingStatus)) score += SCORE.livingMismatch;
        return { score, reasons };
    }

    function knownDays(event)
    {
        return event?.state === 'known' ? dateDays(event) : null;
    }

    // One life cannot hold both records: one died before the other was born,
    // or the earliest birth and the latest death are over 110 years apart.
    function lifespanConflict(left, right)
    {
        for (const [birthEvent, deathEvent] of [[left.birth, right.death], [right.birth, left.death]])
        {
            const birth = knownDays(birthEvent), death = knownDays(deathEvent);
            if (birth && death && (death.max < birth.min || death.min - birth.max > LIFESPAN_DAYS)) return true;
        }
        return false;
    }

    // Two complete exact birth dates name one birth only when at most one
    // part differs, which can be a typing slip.
    function separateBirths(left, right)
    {
        const full = event => event?.state === 'known' && dateType(event) === 'Exact date'
            && event.first?.year && event.first?.month && event.first?.day;
        if (!full(left) || !full(right) || (left.calendar || 'Gregorian') !== (right.calendar || 'Gregorian')) return false;
        return ['year', 'month', 'day'].filter(key => left.first[key] !== right.first[key]).length >= 2;
    }

    function sameDayAndMonth(left, right)
    {
        const a = left?.first || {}, b = right?.first || {};
        return Boolean(a.month && a.day && a.month === b.month && a.day === b.day);
    }

    // Given names are the first word of each first name, so a patronymic or
    // middle name kept in the first-name field (Мария Ивановна) is not
    // compared as part of the given name.
    function givenNames(sets)
    {
        return [...new Set(sets.first.map(value => words(value)[0]).filter(meaningfulName))];
    }

    function middleNamesAgree(left, right)
    {
        const initial = value => nameKey(value).replace(/\.$/, '');
        return left.some(a => right.some(b =>
        {
            const x = initial(a), y = initial(b);
            if (x.length === 1 || y.length === 1) return x[0] === y[0];
            return gradeName(x, y) !== 'none';
        }));
    }

    function seniority(person)
    {
        const key = nameKey(person?.names?.suffix).replace(/[.,]/g, '').trim();
        return SENIORITY.test(key) ? key : '';
    }

    // Two people's names that could belong to one person: given names match,
    // and so do patronymics or middle names and surnames when both have them.
    function namesCouldMatch(left, right)
    {
        const a = nameSets(left), b = nameSets(right);
        const pairGrade = (x, y) => best(x.map(value => bestGrade(value, y)));
        if (GRADE[pairGrade(givenNames(a), givenNames(b))] < GRADE.near) return false;
        if (a.middle.length && b.middle.length && !middleNamesAgree(a.middle, b.middle)) return false;
        return !a.surname.length || !b.surname.length || GRADE[pairGrade(a.surname, b.surname)] >= GRADE.near;
    }

    // Both have a recorded father, or both a recorded mother, and no two of
    // them can be the same person.
    function differentParents(leftParents, rightParents)
    {
        for (const gender of ['male', 'female'])
        {
            const role = parents => parents.filter(parent => String(parent?.gender || '').toLowerCase() === gender);
            const a = role(leftParents), b = role(rightParents);
            if (a.length && b.length && !a.some(x => b.some(y => x === y || x.id && x.id === y.id || namesCouldMatch(x, y))))
                return true;
        }
        return false;
    }

    // Potential duplicate people in Review Center: two saved records. Given
    // names and surnames must match exactly or nearly (or one record has no
    // surname, the given name is exact and the births agree), patronymics or
    // middle names must agree when both have them, and something besides the
    // name must corroborate. Dates that cannot fit one life, two separate
    // births, different recorded parents or a seniority suffix (Мл., Jr.)
    // rule a pair out. `commonPlace` tells whether a place is shared by so
    // many people that it does not corroborate on its own.
    function duplicateVerdict(left, right, { places = new Map(), sharedParent = false, sharedPartner = false,
        parentAndChild = false, leftParents = [], rightParents = [], commonPlace = () => false,
        leftSets = nameSets(left), rightSets = nameSets(right) } = {})
    {
        if (genderConflict(left.gender, right.gender)) return null;
        if (seniority(left) !== seniority(right)) return null;
        const birth = compareDates(left.birth, right.birth);
        const death = compareDates(left.death, right.death);
        if (birth.grade === 'conflict' || death.grade === 'conflict') return null;
        if (parentAndChild && !agrees(birth.grade)) return null;
        if (lifespanConflict(left, right) || separateBirths(left.birth, right.birth)) return null;
        // Children of one parent born years apart are namesake siblings,
        // unless only the year differs.
        if (sharedParent && birth.yearGap >= 2 && !agrees(birth.grade) && !sameDayAndMonth(left.birth, right.birth)) return null;
        const pairGrade = (a, b) => best(a.map(value => bestGrade(value, b)));
        const given = pairGrade(givenNames(leftSets), givenNames(rightSets));
        if (GRADE[given] < GRADE.near) return null;
        if (leftSets.middle.length && rightSets.middle.length && !middleNamesAgree(leftSets.middle, rightSets.middle)) return null;
        const surname = pairGrade(leftSets.surname, rightSets.surname);
        const oneMissingSurname = !leftSets.surname.length || !rightSets.surname.length;
        if (GRADE[surname] < GRADE.near && !(oneMissingSurname && given === 'exact' && agrees(birth.grade))) return null;
        if (differentParents(leftParents, rightParents)) return null;

        const placeAgrees = key => placesAgree(left[key], right[key], places)
            && !commonPlace(left[key]) && !commonPlace(right[key]);
        const birthPlace = placeAgrees('birth');
        const deathPlace = !birthPlace && placeAgrees('death');
        const strong = Number(agrees(birth.grade)) + Number(agrees(death.grade)) + Number(sharedParent);
        const supporting = Number(sharedPartner) + Number(birthPlace || deathPlace);
        const exactNames = given === 'exact' && surname === 'exact';
        const nearNames = GRADE[surname] >= GRADE.near;
        if (!(strong >= 1 || (supporting >= 2 && nearNames) || (supporting >= 1 && exactNames))) return null;
        return { exactNames, birth: agrees(birth.grade), death: agrees(death.grade), birthPlace, deathPlace };
    }

    // Automatic links in the board → Family Tree review: names must be
    // exact (accents and ё folded), compared with the saved name and the
    // name shown in the current language. Alternative names do not count.
    function linkNames(board, candidate, shown = {})
    {
        const same = (typed, values) => meaningfulName(typed)
            && values.some(value => meaningfulName(value) && nameKey(value) === nameKey(typed));
        const given = same(board.first, [candidate.names?.first, shown.first]);
        const surname = same(board.last, [candidate.names?.last, shown.last]);
        const display = same(board.display, [shown.display]);
        return { given, compatible: display || given && surname };
    }

    return { GRADE, YEAR_TOLERANCE, nameKey, meaningfulName, words, gradeName, bestGrade, gradeFirstName,
        nameSets, compareDates, agrees, placesAgree, genderConflict, livingMismatch,
        matchDraft, duplicateVerdict, linkNames };
})();
