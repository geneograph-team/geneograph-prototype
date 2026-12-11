/* ---------- People filter configuration ---------- */

const PEOPLE_FILTER_EMPTY_YEARS = Object.freeze({ mode: '', from: '', to: '' });

// Saved filters made before a criterion existed load with that criterion at its default.
const defaultPeopleFilters =
    Object.freeze({
        relativesOf: '',
        relations: Object.freeze([]),
        relativesGenerations: 'all',
        givenName: '',
        surnames: Object.freeze([]),
        birthPlaceIds: Object.freeze([]),
        birthYear: PEOPLE_FILTER_EMPTY_YEARS,
        deathPlaceIds: Object.freeze([]),
        deathYear: PEOPLE_FILTER_EMPTY_YEARS,
        gender: 'any',
        living: 'Any',
        sourceLinks: 'all'
    });

// Surnames include maiden names, so one choice finds a person by either.
function peopleSurnameFilterOptions()
{
    const values = new Map();
    getPeople(currentProjectId())
        .filter(person => person && !person.deleted)
        .forEach(person =>
        {
            const seen = new Set();
            for (const nameField of ['last', 'maiden'])
            {
                const surname = String(person.names?.[nameField] || '').trim();
                const key = normalizeSharedFilterSearch(surname);
                if (!surname || seen.has(key)) continue;
                seen.add(key);
                const existing = values.get(key);
                if (existing)
                {
                    existing.count += 1;
                    if (existing.nameField === nameField) existing.records.push(person);
                }
                else values.set(key, { value: surname, label: surname, recordKind: 'person', records: [person], nameField, count: 1 });
            }
        });
    const collator = new Intl.Collator(i18nLanguage(), { sensitivity: 'base' });
    return [...values.values()].sort((left, right) => collator.compare(left.label, right.label));
}

// Birth or death places in use, plus "Unknown … place" for people without one.
function peopleEventPlaceFilterOptions(eventKey)
{
    const unknownLabel = peopleText(eventKey === 'death' ? 'filters.unknownDeathPlace' : 'filters.unknownBirthPlace');
    const counts = new Map();
    let unknownCount = 0;
    getPeople(currentProjectId())
        .filter(person => person && !person.deleted)
        .forEach(person =>
        {
            const placeId = String(person[eventKey]?.placeId || '').trim();
            if (!placeId) unknownCount += 1;
            else counts.set(placeId, (counts.get(placeId) || 0) + 1);
        });
    const options = [...counts.entries()].map(([placeId, count]) =>
    {
        const place = getPlace(placeId);
        const fallbackLabel = cleanEditFieldValue(getPlaceDisplay(placeId));
        const displayLabel = peopleDisplayPlaceEvent('place', place, 'name', placeId, place?.name || fallbackLabel)
            || fallbackLabel;
        return {
            value: placeId,
            label: displayLabel,
            recordKind: 'place',
            records: place ? [place] : [],
            keywords: [fallbackLabel, ...(place?.alternativeNames || [])].filter(Boolean),
            count
        };
    });
    if (unknownCount)
        options.push({ value: SHARED_FILTER_UNKNOWN_VALUE, label: unknownLabel, localize: true, count: unknownCount });
    const collator = new Intl.Collator(i18nLanguage(), { sensitivity: 'base' });
    return options.sort((left, right) => collator.compare(left.label, right.label));
}

function peopleEventPlaceFilterField(key, eventKey, labelKey, placeholderKey)
{
    return Object.freeze({
        key,
        get section() { return peopleText(`filters.sections.${eventKey}`); },
        get label() { return peopleText(labelKey); },
        control: 'combobox',
        multiple: true,
        get placeholder() { return peopleText(placeholderKey); },
        searchOnly: true,
        getPinnedOptions: () => peopleEventPlaceFilterOptions(eventKey)
            .filter(option => option.value === SHARED_FILTER_UNKNOWN_VALUE),
        getOptions: () => peopleEventPlaceFilterOptions(eventKey)
    });
}

/* ---------- Relatives of a person ---------- */

const PEOPLE_RELATIVES_DEFAULT = 'default';
const PEOPLE_RELATIONS = Object.freeze(['ancestors', 'descendants', 'siblings', 'partners', 'blood']);
const PEOPLE_RELATIONS_DEFAULT = Object.freeze(['ancestors', 'descendants']);

// "Default person" follows the tree settings, so a saved filter keeps working when it changes.
function peopleRelativesReferenceId(value, projectId = currentProjectId())
{
    return value === PEOPLE_RELATIVES_DEFAULT ? treeDefaultPersonId(projectId) : value;
}

function peopleRelativesDefaultOption(projectId = currentProjectId())
{
    const person = getPerson(treeDefaultPersonId(projectId));
    const name = person ? formatPersonFullName(person) : '';
    return { value: PEOPLE_RELATIVES_DEFAULT, person, localize: true,
        label: name ? peopleText('filters.defaultPersonNamed', { name }) : peopleText('filters.defaultPerson') };
}

function peopleRelativesPersonOptions()
{
    const projectId = currentProjectId();
    return [peopleRelativesDefaultOption(projectId), ...getPeople(projectId)
        .filter(person => person && !person.deleted)
        .map(person => ({ value: person.id, label: formatPersonFullName(person) || unknownPersonName(person),
            person, recordKind: 'person', records: [person] }))];
}

// One chip text, for example "Archibald Whiskerfield · Descendants, Partners · 2 generations".
function peopleRelativesSummary(filters)
{
    const relations = filters.relations.map(value => peopleText(`filters.relations.${value}`)).join(', ');
    const generations = filters.relativesGenerations === 'all'
        ? '' : ` · ${peopleText('filters.generationsCount', { count: Number(filters.relativesGenerations) })}`;
    const reference = peopleRelativesReferenceId(filters.relativesOf);
    const person = getPeople(currentProjectId()).find(item => item.id === reference && !item.deleted);
    const name = person ? formatPersonFullName(person) : peopleText('filters.personNotFound');
    const label = reference === peopleReferenceId() ? '' : peopleRelationshipLabel(reference);
    return `${name}${label ? ` (${label})` : ''} · ${relations}${generations}`;
}

// The person relationship labels are computed from: the project's default person.
function peopleReferenceId(projectId = currentProjectId())
{
    const people = projectPeopleIndex(acquireProjectReadModel(projectId));
    const defaultId = validProjectById(projectId)?.defaultPersonId;
    return people.rawById.has(defaultId) ? defaultId : people.rawById.values().next().value?.id || '';
}

// A person's relationship to the default person, as shown in the Relationship column.
function peopleRelationshipLabel(personId, projectId = currentProjectId())
{
    return formatKinshipLabel(peopleRelationshipDescriptor(personId, projectId));
}

// The same relationship with its full route, for a relative by marriage: shown on hover
// and on the chosen person's identity.
function peopleRelationshipDetail(personId, projectId = currentProjectId())
{
    const descriptor = peopleRelationshipDescriptor(personId, projectId);
    return formatKinshipChain(descriptor) || formatKinshipLabel(descriptor);
}

// The line under a person's name on the person card and profile header: their
// relationship to the default person, a star marker on the default person, and nothing
// for someone with no connection.
function renderPeopleRelationshipLine(personId, className = '')
{
    const descriptor = peopleRelationshipDescriptor(personId, currentProjectId());
    if (!descriptor) return '';
    const isReference = descriptor.kind === 'self';
    const label = isReference
        ? peopleText('relationships.kinship.defaultPerson')
        : formatKinshipLabel(descriptor);
    if (!label) return '';
    // Any other person's label opens the relationship diagram; its route shows on hover.
    const action = isReference
        ? `<span class="people-relationship-line-icon" aria-hidden="true">${icon.star}</span><span class="text-action">${escapeHtml(label)}</span>`
        : `<button class="text-action" type="button" data-relationship-diagram="${escapeHtml(personId)}" aria-haspopup="dialog"
            title="${escapeHtml(formatKinshipChain(descriptor) || peopleText('relationshipDiagram.showDiagram'))}">${escapeHtml(label)}</button>`;
    return `<p class="people-relationship-line${className ? ` ${className}` : ''}">${action}</p>`;
}

function peopleRelationshipDescriptor(personId, projectId)
{
    return projectRelationshipLabels(acquireProjectReadModel(projectId), peopleReferenceId(projectId)).get(personId);
}

function peopleYearFilterField(key, labelKey, section)
{
    return Object.freeze({
        key,
        get section() { return peopleText(`filters.sections.${section}`); },
        get label() { return peopleText(labelKey); },
        control: 'year-range',
        defaultValue: PEOPLE_FILTER_EMPTY_YEARS
    });
}

// Sections in the Filters modal: Name, Birth, Death, Records, then Relatives.
const peopleFilterOption = (value, labelKey) => Object.freeze({ value, get label() { return peopleText(labelKey); } });

const peopleFilterSchema =
    Object.freeze([
        Object.freeze({
            get section() { return peopleText('filters.sections.name'); },
            key: 'givenName',
            get label() { return peopleText('editor.firstName'); },
            control: 'text',
            defaultValue: '',
            get placeholder() { return peopleText('filters.givenNamePlaceholder'); }
        }),
        Object.freeze({
            get section() { return peopleText('filters.sections.name'); },
            key: 'surnames',
            get label() { return peopleText('editor.lastName'); },
            control: 'combobox',
            multiple: true,
            get placeholder() { return peopleText('filters.searchSurnames'); },
            searchOnly: true,
            getOptions: peopleSurnameFilterOptions
        }),
        Object.freeze({
            get section() { return peopleText('filters.sections.name'); },
            key: 'gender',
            get label() { return peopleText('common.gender'); },
            control: 'select',
            defaultValue: 'any',
            options: Object.freeze([
                peopleFilterOption('any', 'filters.any'), peopleFilterOption('male', 'common.male'),
                peopleFilterOption('female', 'common.female'), peopleFilterOption('unknown', 'common.unknown')
            ])
        }),
        Object.freeze({
            get section() { return peopleText('filters.sections.name'); },
            key: 'living',
            get label() { return peopleText('filters.livingStatus'); },
            control: 'select',
            defaultValue: 'Any',
            options: Object.freeze([
                peopleFilterOption('Any', 'filters.any'), peopleFilterOption('Living', 'common.living'),
                peopleFilterOption('Deceased', 'common.deceased'), peopleFilterOption('Unknown', 'common.unknown')
            ])
        }),
        peopleYearFilterField('birthYear', 'common.birthYear', 'birth'),
        peopleEventPlaceFilterField('birthPlaceIds', 'birth', 'common.birthPlace', 'filters.searchBirthPlaces'),
        peopleYearFilterField('deathYear', 'filters.deathYear', 'death'),
        peopleEventPlaceFilterField('deathPlaceIds', 'death', 'common.deathPlace', 'filters.searchDeathPlaces'),
        Object.freeze({
            get section() { return peopleText('filters.sections.records'); },
            key: 'sourceLinks',
            get label() { return peopleText('common.sources'); },
            control: 'select',
            defaultValue: 'all',
            options: Object.freeze([
                peopleFilterOption('all', 'filters.anySourceStatus'),
                peopleFilterOption('linked', 'filters.withSources'),
                peopleFilterOption('unlinked', 'filters.withoutSources')
            ])
        }),
        Object.freeze({
            get section() { return peopleText('filters.sections.relatives'); },
            key: 'relativesOf',
            get label() { return peopleText('filters.relativesOf'); },
            control: 'combobox',
            layout: 'full',
            defaultValue: '',
            get placeholder() { return peopleText('filters.searchPeople'); },
            searchOnly: true,
            personSearch: true,
            getPinnedOptions: () => [peopleRelativesDefaultOption()],
            getOptions: peopleRelativesPersonOptions,
            // One person, shown as in the Tree settings branch picker.
            renderSelectedIdentity: (value, label) =>
            {
                const person = getPeople(currentProjectId()).find(item =>
                    item.id === peopleRelativesReferenceId(value) && !item.deleted);
                return value === PEOPLE_RELATIVES_DEFAULT && person
                    ? sharedFilterPersonIdentity(person, formatPersonFullName(person), peopleText('filters.defaultTag'))
                    : sharedFilterPersonIdentity(person, label, person && person.id !== peopleReferenceId()
                        ? peopleRelationshipDetail(person.id) : '');
            }
        }),
        // Relation and Generations wait for a person; at least one relation stays on.
        Object.freeze({
            get section() { return peopleText('filters.sections.relatives'); },
            key: 'relations',
            get label() { return peopleText('filters.relation'); },
            control: 'pills',
            multiple: true,
            layout: 'full',
            requires: 'relativesOf',
            get requiresHint() { return peopleText('filters.choosePersonFirst'); },
            enabledDefault: PEOPLE_RELATIONS_DEFAULT,
            minSelected: 1,
            getOptions: () => PEOPLE_RELATIONS.map(value =>
                ({ value, label: peopleText(`filters.relations.${value}`), localize: true }))
        }),
        Object.freeze({
            get section() { return peopleText('filters.sections.relatives'); },
            key: 'relativesGenerations',
            get label() { return peopleText('filters.generations'); },
            control: 'select',
            requires: 'relativesOf',
            defaultValue: 'all',
            options: Object.freeze([
                peopleFilterOption('all', 'filters.allGenerations'),
                ...[1, 2, 3, 4, 5].map(count => Object.freeze({ value: String(count),
                    get label() { return peopleText('filters.generationsCount', { count }); } }))
            ])
        })
    ]);

function peopleFiltersWithDefaults(
    filters = state.peopleFilters
)
{
    const values = cloneSharedFilterValues(peopleFilterSchema, { ...defaultPeopleFilters, ...(filters || {}) });
    // Relation and generations only mean something with a person chosen.
    if (!values.relativesOf)
    {
        values.relations = [];
        values.relativesGenerations = 'all';
    }
    return values;
}

function renderPeopleFilterFields(
    filters = defaultPeopleFilters,
    prefix = 'people-filter'
)
{
    return renderSharedFilterFields({
        schema:
          peopleFilterSchema,

        values:
          peopleFiltersWithDefaults(
              filters
          ),

        prefix
    });
}

function bindPeopleFilterFields(
    root,
    filters,
    prefix,
    onChange =
        () =>
        {}
)
{
    const controller =
        bindSharedFilterFields(
            root,
            {
                schema:
              peopleFilterSchema,

                values:
              peopleFiltersWithDefaults(
                  filters
              ),

                prefix,
                onChange
            }
        );

    root.peopleFilterController =
        controller;

    return controller;
}

function readPeopleFilterFields(
    root
)
{
    return (
        root
            ?.peopleFilterController
            ?.getValues()
        || peopleFiltersWithDefaults(
            defaultPeopleFilters
        )
    );
}

function resetPeopleFilterFields(
    root
)
{
    root
        ?.peopleFilterController
        ?.reset();
}

const peopleColumnGroups = [
    ['Identity & personal', [
        ['living', 'Living status', 120, true], ['gender', 'Gender', 104],
        ['middle', 'Middle name / Patronymic', 200], ['maiden', 'Maiden name', 145], ['religion', 'Religion', 135]
    ]],
    ['Life events', [
        ['birth', 'Birth date', 130, true], ['birthPlace', 'Birth place', 175, true],
        ['death', 'Death date', 130, true], ['deathPlace', 'Death place', 175, true],
        ['age', 'Age / Age at death', 150], ['baptismDate', 'Baptism date', 138],
        ['baptismPlace', 'Baptism place', 175], ['burialPlace', 'Burial place', 175], ['causeOfDeath', 'Cause of death', 160]
    ]],
    ['Family', [['relationship', 'Relationship', 150], ['children', 'Children count', 130]]],
    ['Record metadata', [['created', 'Created', 130], ['updated', 'Last updated', 130]]]
];
const peopleColumns = peopleColumnGroups.flatMap(([, columns]) => columns);
const defaultPeopleColumns = Object.fromEntries(peopleColumns.map(([key, , , enabled]) => [key, Boolean(enabled)]));
const peopleFixedColumnWidth = 48 + 220 + 52;

let peopleSavedViews = [
    {
        id:
          'whiskerfield-line',

        name:
          'Whiskerfield surname',

        description:
          'All Whiskerfield surname records.',

        filters: {
            surnames:
            ['Whiskerfield']
        }
    },

    {
        id:
          'meowbridge-places',

        name:
          'Meowbridge place',

        description:
          'People and records connected to Meowbridge.',

        filters: {
            birthPlaceIds:
            ['place-meowbridge']
        }
    },

    {
        id:
          'born-before-1900',

        name:
          'Born before 1900',

        description:
          'People born before 1900.',

        filters: {
            birthYear: { mode: 'before', from: '1900', to: '' }
        }
    }
];

peopleSavedViews.forEach(view =>
{
    view.projectId = 'p1';
    view.sampleName = view.name;
    view.sampleDescription = view.description;
});

function peopleSavedViewText(view, field)
{
    const value = view?.[field] || '';
    const original = field === 'name' ? view?.sampleName : view?.sampleDescription;
    const isSampleOwner = Boolean(view?.projectId) && isBuiltInSampleProject(view.projectId);
    if (isSampleOwner && original && value === original)
    {
        const group = field === 'name' ? 'builtInViewNames' : 'builtInViewDescriptions';
        return peopleText(`filters.${group}.${view.id}`, { defaultValue: value });
    }
    return value;
}

function peopleProjectSavedViews()
{
    return peopleSavedViews.filter(view => view.projectId === currentProjectId());
}

function peopleDirectoryContext(projectId = currentProjectId())
{
    const context = acquireProjectReadModel(projectId);
    const people = projectPeopleIndex(context);
    const referenceId = peopleReferenceId(projectId);
    const variant = [state.language, referenceId || '', sampleData.sourceLinks];
    return context.read('people:directory', ['people', 'families', 'places', 'sources', 'archive', 'events'], id =>
    {
        const peopleById = people.eligibleById;
        const labels = projectRelationshipLabels(context, referenceId);
        const placeLabels = new Map();
        const placeLabel = event =>
        {
            const id = event?.placeId;
            if (id && !placeLabels.has(id))
            {
                const place = getPlace(id);
                const label = place
                    ? cleanEditFieldValue(
                        localizedBuiltInSampleField('place', place, 'name', { projectId: place.projectId, currentValue: place.name || '' })
                    )
                    : cleanEditFieldValue(getPlaceDisplay(id));
                placeLabels.set(id, label);
            }
            return placeLabels.get(id) || cleanEditFieldValue(event?.placeText);
        };

        const sourceIdsByPerson = new Map();
        const sourceLinks = id ? sourceLinksForProject(id) : [];
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
        if (trace) appPerf.count(trace, 'sourceLinksScanned', sourceLinks.length, true);
        for (const link of sourceLinks)
        {
            if (link.targetType !== 'person' || !link.sourceId || !peopleById.has(link.targetId)) continue;
            if (!sourceIdsByPerson.has(link.targetId)) sourceIdsByPerson.set(link.targetId, new Set());
            sourceIdsByPerson.get(link.targetId).add(link.sourceId);
        }

        const records = people.eligible.map(person =>
        {
            const baseRecord = toPeopleQueryRecord(person, labels, placeLabel);
            const displayName = peopleDisplayPersonName(person) || baseRecord.name;
            const displayBirthPlace = person.birth?.placeId
                ? baseRecord.birthPlace
                : peopleDisplayPlaceEvent('person', person, 'birth.placeText', '', baseRecord.birthPlace);
            const record = {
                ...baseRecord,
                name: displayName,
                first: peopleDisplayPersonSegment(person, 'first', person.names?.first || '') || baseRecord.first,
                birthPlace: displayBirthPlace,
                birthFact: person.birth,
                deathFact: person.death,
                deathPlaceId: person.death?.placeId || '',
                maiden: person.names?.maiden || '',
                gender: person.gender || 'unknown',
                givenNameText: normalizeSharedFilterSearch([person.names?.first, person.names?.middle,
                    peopleDisplayPersonSegment(person, 'first', ''), peopleDisplayPersonSegment(person, 'middle', '')]
                    .filter(Boolean).join(' ')),
                sourceCount: sourceIdsByPerson.get(person.id)?.size || 0
            };
            const sourceStatus = getPeopleSourceStatus(record);
            // The relationship is searchable in English as well as the interface language.
            const localizedMeta = [formatKinshipLabel(record.relation), peopleLivingStatusLabel(record.living), sourceStatus].filter(Boolean);
            record.personSearchText = personSearchHaystack(person, [
                baseRecord.name,
                displayName,
                baseRecord.birthPlace,
                displayBirthPlace,
                formatKinshipLabel(record.relation, { lng: 'en' }),
                record.living,
                sourceStatus,
                ...localizedMeta
            ]);
            return record;
        });
        return Object.freeze({ peopleById, records: Object.freeze(records.map(Object.freeze)), language: state.language });
    }, variant);
}

function peopleProjectHasPeople(projectId = currentProjectId())
{
    return projectPeopleIndex(acquireProjectReadModel(projectId)).eligibleById.size > 0;
}

function peopleProfilePerson(personId, projectId = currentProjectId())
{
    return projectPeopleIndex(acquireProjectReadModel(projectId)).eligibleById.get(personId) || null;
}

function selectedPeoplePerson(peopleById)
{
    const person = peopleById.get(state.selectedPeopleId) || peopleById.get('silver') || peopleById.values().next().value;
    state.selectedPeopleId = person?.id || '';
    return person || null;
}

function parsePeoplePrototypeDate(value)
{
    const model = normalizeGenealogyDateInput(value), parts = model.first;
    if (model.dateType !== 'Exact date' || !parts.year || !parts.month || !parts.day) return null;
    const civil = genealogyCivilFromDay(genealogyDayNumber(parts.year, parts.month, parts.day, model.calendar));
    const date = new Date(0); date.setFullYear(civil.year, civil.month - 1, civil.day); date.setHours(0, 0, 0, 0);
    return date;
}

function peopleSortDateValue(value)
{
    const text = String(value || '').trim().toLowerCase();

    if (!text || text === '-') return Number.NaN;
    if (text === 'just now' || text === 'today') return Number.MAX_SAFE_INTEGER;
    if (text === 'yesterday') return Number.MAX_SAFE_INTEGER - 1;

    const date = genealogyDateSortValue(value);
    return Number.isFinite(date) ? date : Number.NaN;
}

function sortPeopleRecords(
    records,
    sort = state.peopleSort
)
{
    return appSortRecords(records, {
        field:
          sort,

        direction:
          state.peopleSortDirection,

        extractors: {
            first: {
                type: 'text',
                get: record =>
                    record.first
            },

            last: {
                type: 'text',
                get: record =>
                    record.surname
            },

            birth: {
                type: 'number',
                get: record =>
                    peopleSortDateValue(
                        record.birth
                    )
            },

            // Closest first; people with no connection last.
            relationship: {
                type: 'number',
                get: record => record.relation?.closeness ?? Number.NaN
            },

            updated: {
                type: 'number',
                get: record =>
                    appSortTimestamp(
                        record.updatedAt
                    )
            },

            created: {
                type: 'number',
                get: record =>
                    appSortTimestamp(
                        record.createdAt
                    )
            }
        },

        getFallback:
          record => record.name
    });
}

function peopleHeroLifeSummaryItems(
    person,
    options = {}
)
{
    const birth =
        cleanGenealogyDateText(
            person?.birth
        );

    const death =
        cleanGenealogyDateText(
            person?.death
        );

    const birthDate =
        parsePeoplePrototypeDate(
            person?.birth
        );

    const deathDate =
        parsePeoplePrototypeDate(
            person?.death
        );

    const livingStatus =
        normalizeLivingStatus(
            person?.living
          ?? person?.livingStatus
        );

    const isLiving =
        livingStatus === 'Living';

    const showsDeath =
        livingStatus !== 'Living';

    const central = person?.id ? getPerson(person.id) : null;
    const birthPlace = options.includeBirthPlace
        ? peopleDisplayPlaceEvent('person', central || person, 'birth.placeText', central?.birth?.placeId || person?.birthPlaceId, person?.birthPlace || '')
        : '';

    const deathPlace = options.includeDeathPlace
        ? peopleDisplayPlaceEvent('person', central || person, 'death.placeText', central?.death?.placeId || '', person?.deathPlace || '')
        : '';

    const currentAge = isLiving ? genealogyAgeRange(central?.birth || person?.birth) : null;

    const items = [
        {
            kind: 'birth',
            label: peopleText('common.birth'),
            value:
            birth || peopleText('common.unknown'),
            detail:
            currentAge !== null
                ? peopleText('directory.ageDetail', { age: currentAge })
                : '',
            place:
            birthPlace
        }
    ];

    if (showsDeath)
    {
        const ageAtDeath = genealogyAgeRange(central?.birth || person?.birth, central?.death || person?.death);

        items.push({
            kind: 'death',
            label: peopleText('common.death'),
            value:
            death || peopleText('common.unknown'),
            detail:
            ageAtDeath !== null
                ? peopleText('directory.ageDetail', { age: ageAtDeath })
                : '',
            place:
            deathPlace
        });
    }

    return items;
}

function renderPeopleHeroLifeSummary(
    person,
    options = {}
)
{
    const items =
        peopleHeroLifeSummaryItems(
            person,
            options
        );

    return `
        <div
          class="profile-hero-life"
          role="list"
>

          ${items
                .map(item => `
              <div
                class="profile-hero-life-item${options.showEventIcons ? ' profile-hero-life-item--with-icon' : ''}"
                role="listitem">

                ${options.showEventIcons
                    ? `
                  <span class="profile-hero-life-icon" aria-hidden="true">
                    ${item.kind === 'birth' ? icon.birth : icon.death}
                  </span>
                `
                    : ''}

                <span class="profile-hero-life-label">
                  ${escapeHtml(item.label)}
                </span>

                <div class="profile-hero-life-details">
                  <div class="profile-hero-life-primary">
                    <strong>
                      ${escapeHtml(item.value)}
                    </strong>

                    ${item.detail
                        ? `
                      <span class="profile-hero-life-age">
                        ${escapeHtml(item.detail)}
                      </span>
                    `
                        : ''}
                  </div>

                  ${item.place
                    ? `
                    <span class="profile-hero-life-place" data-user-content>
                      ${escapeHtml(item.place)}
                    </span>
                  `
                    : ''}
                </div>
              </div>
            `)
                .join('')}
        </div>
      `;
}

function peopleTableMinimumWidth(columns)
{
    return peopleFixedColumnWidth + peopleColumns.reduce((total, [key, , width]) =>
        total + (columns[key] ? width : 0), 0);
}

// Calculate defaults only on first directory mount or an explicit Reset.
function initialPeopleColumns(width)
{
    const columns = { ...defaultPeopleColumns };
    for (const key of ['deathPlace', 'birthPlace'])
        if (peopleTableMinimumWidth(columns) > width) columns[key] = false;
    return columns;
}

function peopleColumnsCustomized()
{
    const { peopleVisibleColumns: columns, peopleColumnDefaults: defaults } = state;
    return Boolean(columns && defaults && peopleColumns.some(([key]) => columns[key] !== defaults[key]));
}

function initializePeopleTableColumns()
{
    if (state.peopleVisibleColumns !== null) return;
    const wrap = main.querySelector('.people-table-wrap');
    const table = wrap?.querySelector('.people-table');
    if (!table || wrap.clientWidth <= 0) return;

    const defaults = initialPeopleColumns(wrap.clientWidth);
    state.peopleColumnDefaults = defaults;
    state.peopleVisibleColumns = { ...defaults };

    // The first render provisionally includes the default columns so we can
    // measure the mounted container. Remove only the initially omitted cells.
    table.style.minWidth = `${peopleTableMinimumWidth(defaults)}px`;
    for (const cell of table.querySelectorAll('[data-people-table-column]'))
        if (!defaults[cell.dataset.peopleTableColumn]) cell.remove();
}

function getPeopleSourceCount(
    person
)
{
    if (!person?.id)
    {
        return 0;
    }

    if (
        Number.isInteger(
            person.sourceCount
        )
    )
    {
        return person.sourceCount;
    }

    const centralPerson =
        getPerson(
            person.id
        );

    if (!centralPerson)
    {
        return 0;
    }

    return sourceIdsForTarget(
        'person',
        centralPerson.id,
        centralPerson.projectId
    ).length;
}

function peopleLivingStatusLabel(value)
{
    if (value === 'Living') return peopleText('common.living');
    if (value === 'Deceased') return peopleText('common.deceased');
    if (value === 'Unknown') return peopleText('common.unknown');
    return '';
}

function getPeopleSourceStatus(
    person
)
{
    const count =
        getPeopleSourceCount(
            person
        );

    return peopleText('directory.sourcesLinked', { count });
}

// One no-results state for search, filters or both; it offers only the actions
// that apply, and each keeps the other criterion.
function renderPeopleNoResults()
{
    const searching = Boolean(String(state.peopleSearch || '').trim());
    const filtering = hasActivePeopleFilters();
    return `<div class="people-no-results">
        <span class="people-no-results-icon" aria-hidden="true">${icon.searchOff}</span>
        <h2 id="peopleEmptyTitle">${escapeHtml(peopleText('directory.noMatches'))}</h2>
        <p>${escapeHtml(peopleText('directory.noMatchesBody'))}</p>
        <div class="people-no-results-actions">
          ${searching ? `<button class="button secondary" type="button" data-people-empty-clear-search>${escapeHtml(peopleText('directory.clearSearch'))}</button>` : ''}
          ${filtering ? `<button class="button secondary" type="button" data-people-empty-reset-filters>${escapeHtml(peopleText('directory.resetFilters'))}</button>` : ''}
        </div>
      </div>`;
}

function hasActivePeopleFilters(
    filters = state.peopleFilters
)
{
    const normalized =
        peopleFiltersWithDefaults(
            filters
        );

    return peopleFilterSchema
        .some(definition =>
            sharedFilterValueIsActive(
                definition,
                normalized[
                    definition.key
                ]
            )
        );
}

function activePeopleFilterEntries(
    filters = state.peopleFilters
)
{
    const normalized =
        peopleFiltersWithDefaults(
            filters
        );

    // Relatives of, Relation and Generations show as one chip.
    return peopleFilterSchema
        .filter(definition => !['relations', 'relativesGenerations'].includes(definition.key)
            && sharedFilterValueIsActive(definition, normalized[definition.key]))
        .map(definition => [
            definition.key,
            definition.label,
            definition.key === 'relativesOf'
                ? peopleRelativesSummary(normalized)
                : sharedFilterDisplayValue(definition, normalized[definition.key])
        ]);
}

function activePeopleFilterCount(
    filters = state.peopleFilters
)
{
    return activePeopleFilterEntries(
        filters
    ).length;
}

function peopleRecordsMatchingFilters(
    records,
    filters,
    searchQuery =
        state.peopleSearch
)
{
    const normalized =
        peopleFiltersWithDefaults(
            filters
        );

    const selectedSurnames =
        new Set(
            normalized.surnames.map(
                normalizeSharedFilterSearch
            )
        );

    const selectedBirthPlaceIds = new Set(normalized.birthPlaceIds);
    const selectedDeathPlaceIds = new Set(normalized.deathPlaceIds);
    const placeMatches = (selected, placeId) =>
        !selected.size || selected.has(placeId || SHARED_FILTER_UNKNOWN_VALUE);
    const givenName = normalizeSharedFilterSearch(normalized.givenName);
    const relatives = normalized.relativesOf
        ? projectRelativeIds(acquireProjectReadModel(currentProjectId()),
            peopleRelativesReferenceId(normalized.relativesOf),
            normalized.relations,
            normalized.relativesGenerations === 'all' ? Infinity : Number(normalized.relativesGenerations))
        : null;

    const tokens = personSearchTokens(searchQuery);

    const filterBirth = Boolean(normalized.birthYear.mode && normalized.birthYear.from);
    const filterDeath = Boolean(normalized.deathYear.mode && normalized.deathYear.from);

    return records.filter(person =>
    {
        if (relatives && !relatives.has(person.id)) return false;

        if (givenName && !String(person.givenNameText || normalizeSharedFilterSearch(person.first)).includes(givenName))
            return false;

        // A surname choice matches the current surname or the maiden name.
        if (selectedSurnames.size
            && !selectedSurnames.has(normalizeSharedFilterSearch(person.surname))
            && !selectedSurnames.has(normalizeSharedFilterSearch(person.maiden ?? getPerson(person.id)?.names?.maiden)))
            return false;

        if (!placeMatches(selectedBirthPlaceIds, person.birthPlaceId)) return false;
        if (!placeMatches(selectedDeathPlaceIds,
            Object.hasOwn(person, 'deathPlaceId') ? person.deathPlaceId : getPerson(person.id)?.death?.placeId))
            return false;

        if (
            filterBirth
          && !genealogyDateMatchesYearFilter(
                (Object.hasOwn(person, 'birthFact') ? person.birthFact : getPerson(person.id)?.birth) || person.birth,
                normalized.birthYear
            )
        )
        {
            return false;
        }

        if (filterDeath && !genealogyDateMatchesYearFilter(
            Object.hasOwn(person, 'deathFact') ? person.deathFact : getPerson(person.id)?.death, normalized.deathYear))
            return false;

        if (normalized.gender !== 'any'
            && (person.gender ?? getPerson(person.id)?.gender ?? 'unknown') !== normalized.gender)
            return false;

        if (
            normalized.living !== 'Any'
          && person.living
            !== normalized.living
        )
        {
            return false;
        }

        const sourceCount = normalized.sourceLinks === 'all' ? 0 : getPeopleSourceCount(person);

        if (
            normalized.sourceLinks
            === 'linked'
          && sourceCount === 0
        )
        {
            return false;
        }

        if (
            normalized.sourceLinks
            === 'unlinked'
          && sourceCount > 0
        )
        {
            return false;
        }

        if (tokens.length)
        {
            const haystack = person.personSearchText || (() =>
            {
                const sourceStatus = getPeopleSourceStatus(person);
                const localizedMeta = [formatKinshipLabel(person.relation), peopleLivingStatusLabel(person.living)].filter(Boolean);
                return personSearchHaystack(person, [
                    person.name, person.birthPlace, formatKinshipLabel(person.relation, { lng: 'en' }), person.living, sourceStatus, ...localizedMeta
                ]);
            })();
            if (!personSearchMatches(tokens, haystack)) return false;
        }

        return true;
    });
}

function peopleFilterResultCount(
    filters
)
{
    return peopleRecordsMatchingFilters(
        peopleDirectoryContext().records,
        filters
    ).length;
}

function peopleFilterApplyLabel(
    filters
)
{
    const count =
        peopleFilterResultCount(
            filters
        );

    return peopleText('directory.showPeople', { count });
}

function filteredPeople(records)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('People')) return filteredPeopleWithDiagnosticsBody(records);
    const trace = appPerf.currentDetailed('People');
    if (!trace) return filteredPeopleWithDiagnosticsBody(records);
    const result = appPerf.measure(trace, 'query', () => filteredPeopleWithDiagnosticsBody(records));
    appPerf.count(trace, 'recordsMatched', result.length, true);
    return result;
}

function filteredPeopleWithDiagnosticsBody(records = peopleDirectoryContext().records)
{
    const filters = peopleFiltersWithDefaults();
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('People');
    if (!trace) return sortPeopleRecords(peopleRecordsMatchingFilters(records, filters));
    appPerf.count(trace, 'recordsScanned', records.length, true);
    const matched = appPerf.measure(trace, 'filter', () => peopleRecordsMatchingFilters(records, filters));
    return appPerf.measure(trace, 'sort', () => sortPeopleRecords(matched));
}

const PEOPLE_ROWS_PER_PAGE_OPTIONS =
    Object.freeze([
        10,
        25,
        50,
        100
    ]);

function normalizePeopleRowsPerPage(
    value = state.peopleRowsPerPage
)
{
    const parsedValue =
        Number(value);

    return PEOPLE_ROWS_PER_PAGE_OPTIONS
        .includes(parsedValue)
        ? parsedValue
        : 25;
}

/*
    * Search, sorting, filters, saved views, and project changes
    * should return the user to the first page.
    *
    * Keeping the reset here avoids duplicating page-reset logic
    * across every filter and search handler.
    */
function peoplePaginationQueryKey()
{
    return JSON.stringify({
        projectId:
          currentProjectId(),

        search:
          String(
              state.peopleSearch || ''
          )
              .trim()
              .toLowerCase(),

        sort: {
            field:
            state.peopleSort
            || 'updated',

            direction:
            normalizeAppSortDirection(
                state.peopleSortDirection
            )
        },

        filters:
          peopleFiltersWithDefaults()
    });
}

function syncPeoplePaginationQuery()
{
    const nextKey =
        peoplePaginationQueryKey();

    if (
        state.peoplePaginationQueryKey
        === nextKey
    )
    {
        return;
    }

    state.peoplePaginationQueryKey =
        nextKey;

    state.peoplePage = 1;
}

function getPeoplePagination(
    totalCount
)
{
    const normalizedTotal =
        Math.max(
            0,
            Number(totalCount) || 0
        );

    const rowsPerPage =
        normalizePeopleRowsPerPage();

    state.peopleRowsPerPage =
        rowsPerPage;

    const totalPages =
        Math.max(
            1,
            Math.ceil(
                normalizedTotal
            / rowsPerPage
            )
        );

    const requestedPage =
        Number(state.peoplePage)
        || 1;

    const currentPage =
        Math.min(
            totalPages,
            Math.max(
                1,
                Math.trunc(
                    requestedPage
                )
            )
        );

    state.peoplePage =
        currentPage;

    const startIndex =
        normalizedTotal
            ? (
                currentPage - 1
            ) * rowsPerPage
            : 0;

    const endIndex =
        Math.min(
            startIndex
          + rowsPerPage,
            normalizedTotal
        );

    return {
        totalCount:
          normalizedTotal,

        rowsPerPage,

        totalPages,

        currentPage,

        startIndex,

        endIndex,

        firstVisible:
          normalizedTotal
              ? startIndex + 1
              : 0,

        lastVisible:
          normalizedTotal
              ? endIndex
              : 0
    };
}

function peoplePaginationTokens(
    currentPage,
    totalPages
)
{
    if (
        totalPages <= 7
    )
    {
        return Array.from(
            {
                length:
              totalPages
            },
            (_, index) =>
                index + 1
        );
    }

    const importantPages =
        [
            1,
            currentPage - 1,
            currentPage,
            currentPage + 1,
            totalPages
        ]
            .filter(
                page =>
                    page >= 1
              && page <= totalPages
            );

    const pages =
        [
            ...new Set(
                importantPages
            )
        ].sort(
            (a, b) =>
                a - b
        );

    const tokens = [];
    let previousPage = 0;

    pages.forEach(page =>
    {
        const gap =
            page - previousPage;

        if (
            previousPage
          && gap === 2
        )
        {
            tokens.push(
                previousPage + 1
            );
        }
        else if (
            previousPage
          && gap > 2
        )
        {
            tokens.push(
                'ellipsis'
            );
        }

        tokens.push(page);

        previousPage =
            page;
    });

    return tokens;
}

function renderPeoplePagination(
    pagination
)
{
    if (
        pagination.totalPages <= 1
    )
    {
        return '';
    }

    const tokens =
        peoplePaginationTokens(
            pagination.currentPage,
            pagination.totalPages
        );

    return `
        <nav
          class="pagination"
          aria-label="${escapeHtml(peopleText('directory.pagesLabel'))}">

          <button
            class="
              page-button
              icon-rotate-left
            "
            type="button"
            data-people-page="${
                pagination.currentPage - 1
            }"
            aria-label="${escapeHtml(peopleText('directory.previousPage'))}"
            ${
                pagination.currentPage === 1
                    ? 'disabled'
                    : ''
            }>
            ${icon.chevron}
          </button>

          ${tokens.map(
                (token, index) =>
                {
                    if (
                        token === 'ellipsis'
                    )
                    {
                        return `
                  <span
                    class="
                      pagination-ellipsis
                    "
                    aria-hidden="true"
                    data-pagination-gap="${
                        index
                    }">
                    …
                  </span>
                `;
                    }

                    const active =
                        token
                === pagination.currentPage;

                    return `
                <button
                  class="
                    page-button
                    ${
                        active
                            ? 'active'
                            : ''
                    }
                  "
                  type="button"
                  data-people-page="${
                        token
                    }"
                  aria-label="${escapeHtml(peopleText('directory.goToPage', { page: token }))}"
                  ${
                        active
                            ? 'aria-current="page"'
                            : ''
                    }>
                  ${token}
                </button>
              `;
                }
            ).join('')}

          <button
            class="page-button"
            type="button"
            data-people-page="${
                pagination.currentPage + 1
            }"
            aria-label="${escapeHtml(peopleText('directory.nextPage'))}"
            ${
                pagination.currentPage
                === pagination.totalPages
                    ? 'disabled'
                    : ''
            }>
            ${icon.chevron}
          </button>
        </nav>
      `;
}

function renderPeopleTableFooter(
    pagination
)
{
    const rangeLabel =
        pagination.totalCount
            ? `${
                pagination.firstVisible
            }–${
                pagination.lastVisible
            }`
            : '0';

    const summaryText = peopleText('directory.showingRange', { range: rangeLabel, count: pagination.totalCount });

    return `
        <div
          class="
            table-footer
            people-table-footer
          ">

          <span
            class="
              people-table-footer-summary
            "
            aria-live="polite">
            ${escapeHtml(summaryText)}
          </span>

          ${renderPeoplePagination(
                pagination
            )}
          <label
            class="people-rows-per-page"
            for="peopleRowsPerPage">

            <span class="people-rows-per-page-label">
              ${escapeHtml(peopleText('directory.rowsPerPage'))}
            </span>

            <span
              class="
                common-select-shell
                people-rows-select-shell
              ">

              <select
                class="
                  common-select
                  people-rows-select
                "
                id="peopleRowsPerPage"
                aria-label="${escapeHtml(peopleText('directory.rowsPerPage'))}">

                ${PEOPLE_ROWS_PER_PAGE_OPTIONS
                    .map(option => `
                    <option
                      value="${option}"
                      ${
                            pagination.rowsPerPage
                          === option
                                ? 'selected'
                                : ''
                        }>
                      ${option}
                    </option>
                  `)
                    .join('')}
              </select>

              <span
                class="
                  common-select-chevron
                  people-rows-select-chevron
                "
                aria-hidden="true">
                ${icon.chevron}
              </span>
            </span>
          </label>
        </div>
      `;
}

function peopleSelectedIdSet()
{
    return new Set(Array.isArray(state.peopleSelectedIds) ? state.peopleSelectedIds : []);
}

function peopleSelectedRecords()
{
    const selectedIds = peopleSelectedIdSet();
    return getPeople(currentProjectId()).filter(person => selectedIds.has(person.id));
}

function prunePeopleSelection(peopleById)
{
    setPeopleSelection(state.peopleSelectedIds, peopleById);
}

function clearPeopleSelection()
{
    state.peopleSelectedIds = [];
    state.peopleSelectionAnchorId = '';
}

function setPeopleSelection(personIds, validIds = new Set(getPeople(currentProjectId()).map(person => person.id)))
{
    state.peopleSelectedIds = [...new Set(Array.isArray(personIds) ? personIds : [])]
        .filter(personId => validIds.has(personId));

    if (!state.peopleSelectedIds.length || !validIds.has(state.peopleSelectionAnchorId))
    {
        state.peopleSelectionAnchorId = '';
    }
}

function togglePeopleSelection(personId, options = {})
{
    const rows = Array.isArray(options.rows) ? options.rows : [];
    const visibleIds = rows.map(person => person.id);
    const selectedIds = peopleSelectedIdSet();
    const anchorIndex = visibleIds.indexOf(state.peopleSelectionAnchorId);
    const personIndex = visibleIds.indexOf(personId);

    if (options.shiftKey && anchorIndex >= 0 && personIndex >= 0)
    {
        const start = Math.min(anchorIndex, personIndex);
        const end = Math.max(anchorIndex, personIndex);
        visibleIds.slice(start, end + 1).forEach(id => selectedIds.add(id));
    }
    else
    {
        if (selectedIds.has(personId)) selectedIds.delete(personId);
        else selectedIds.add(personId);
        state.peopleSelectionAnchorId = personId;
    }

    setPeopleSelection([...selectedIds]);
}

function peopleVisibleSelectionState(rows)
{
    const visibleIds = (Array.isArray(rows) ? rows : []).map(person => person.id);
    const selectedIds = peopleSelectedIdSet();
    const selectedVisibleIds = visibleIds.filter(personId => selectedIds.has(personId));

    return {
        visibleIds,
        selectedVisibleIds,
        allVisibleSelected: visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length,
        someVisibleSelected: selectedVisibleIds.length > 0
    };
}

function renderPeopleActiveFilters()
{
    if (!hasActivePeopleFilters())
    {
        return '';
    }

    const chips = activePeopleFilterEntries()
        .map(([key, displayLabel, value]) =>
        {
            return `
          <span class="filter-chip active-filter-chip">
            <span class="active-filter-chip-copy">
              <strong>${escapeHtml(displayLabel)}:</strong>
              ${['relativesOf', 'givenName', 'surnames', 'birthPlaceIds', 'deathPlaceIds'].includes(key)
                    ? `<span data-user-content>${escapeHtml(value)}</span>`
                    : escapeHtml(value)}
            </span>

            <button
              class="active-filter-chip-remove"
              type="button"
              data-people-remove-filter="${escapeHtml(key)}"
              aria-label="${escapeHtml(peopleText('directory.removeNamedFilter', { label: displayLabel }))}"
              title="${escapeHtml(peopleText('directory.removeFilter'))}">
              ${icon.close}
            </button>
          </span>
        `;
        })
        .join('');

    return `
        <div
          class="people-filterbar"
          aria-label="${escapeHtml(peopleText('directory.activeFiltersLabel'))}">
          ${chips}

          <span class="active-filter-actions">
            <button
              class="text-action"
              type="button"
              id="peopleClearFilters">
              ${escapeHtml(sharedFilterText('resetFilters'))}
            </button>

            <button
              class="people-save-view"
              type="button"
              id="peopleSaveView">
              ${escapeHtml(peopleText('directory.saveFilter'))}
            </button>
          </span>
        </div>
      `;
}

let peopleMobileSearchOpen = false;

function renderPeopleNormalToolbar()
{
    const activeFilterCount =
        activePeopleFilterCount();

    const hasActiveFilters =
        activeFilterCount > 0;

    return `
        <div class="people-toolbar people-normal-toolbar ${peopleMobileSearchOpen ? 'mobile-search-open' : ''}">
          <button class="people-mobile-search-trigger" type="button" data-people-mobile-search aria-label="${escapeHtml(peopleText('directory.searchLabel'))}" title="${escapeHtml(peopleText('directory.searchLabel'))}">${icon.search}</button>
          <label class="app-search-field people-search-field">
            ${icon.search}

            <input
              id="peopleSearch"
              type="search"
              placeholder="${escapeHtml(peopleText('directory.searchPlaceholder'))}"
              value="${escapeHtml(state.peopleSearch)}">
          </label>
          <button class="people-mobile-search-close" type="button" data-people-mobile-search-close aria-label="${escapeHtml(peopleText('common.close'))}" title="${escapeHtml(peopleText('common.close'))}">${icon.close}</button>

          <button
            class="button secondary people-columns-button ${
                peopleColumnsCustomized()
                    ? 'active'
                    : ''
            }"
            type="button"
            id="peopleColumnsButton"
            aria-haspopup="dialog"
            aria-label="${escapeHtml(peopleText('directory.columns'))}"
            title="${escapeHtml(peopleText('directory.columns'))}">
            ${icon.grid}
            <span>${escapeHtml(peopleText('directory.columns'))}</span>
          </button>

          <button
            class="people-filter-button ${
                hasActiveFilters
                    ? 'active'
                    : ''
            }"
            type="button"
            id="peopleFilterButton"
            aria-haspopup="dialog"
            aria-expanded="false"
            aria-label="${escapeHtml(
                hasActiveFilters
                    ? peopleText('directory.filtersActiveCount', { count: activeFilterCount })
                    : peopleText('directory.openPeopleFilters')
            )}">
            <span
              class="people-filter-icon"
              aria-hidden="true">
              ${
                    hasActiveFilters
                        ? icon.filterclear
                        : icon.filter
                }
            </span>

            <span>${escapeHtml(peopleText('common.filters'))}</span>

            ${
                hasActiveFilters
                    ? `
                  <span class="people-filter-count">
                    ${activeFilterCount}
                  </span>
                `
                    : ''
            }
          </button>
          ${renderAppSortControl({
                id: 'peopleSort',
                field: state.peopleSort,
                direction: state.peopleSortDirection,
                ariaLabel: peopleText('directory.sortPeople'),
                options: APP_SORT_OPTIONS.people
            })}
          <button
            class="button primary"
            type="button"
            id="addPeoplePerson"
            aria-label="${escapeHtml(peopleText('directory.addPerson'))}"
            title="${escapeHtml(peopleText('directory.addPerson'))}">
            ${icon.plus}
            <span class="people-add-person-full">${escapeHtml(peopleText('directory.addPerson'))}</span>
            <span class="people-add-person-compact">${escapeHtml(peopleText('common.add'))}</span>
          </button>
        </div>
      `;
}

function renderPeopleBulkToolbar()
{
    const count = peopleSelectedRecords().length;
    return `<div class="bulk-toolbar" role="group" aria-label="${escapeHtml(peopleText('directory.bulkActionsLabel'))}">
        <strong class="bulk-toolbar-summary">${escapeHtml(peopleText('directory.selectedCount', { count }))}</strong>
        <div class="bulk-toolbar-actions people-bulk-actions">
          <button class="button secondary" type="button" data-people-bulk-add-board>${icon.whiteboard} ${escapeHtml(peopleText('directory.addToCanvas'))}</button>
          <button class="button danger" type="button" data-people-bulk-delete>${icon.trash} ${escapeHtml(peopleText('directory.deleteSelected'))}</button>
          <button class="button secondary" type="button" data-people-bulk-clear>${escapeHtml(peopleText('common.clear'))}</button>
        </div>
      </div>`;
}

function renderPeopleDirectoryControls()
{
    const toolbar = state.peopleSelectedIds.length
        ? renderPeopleBulkToolbar()
        : renderPeopleNormalToolbar();

    return `<div class="people-directory-controls">
        <div class="people-toolbar-slot">${toolbar}</div>
        ${renderPeopleActiveFilters()}
      </div>`;
}

function renderPeople(interaction)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('People')) return renderPeopleWithDiagnosticsBody();
    const kind = state.peopleView === 'profile' ? 'profile'
        : ['search', 'filter', 'page', 'sort'].includes(interaction) ? interaction : 'render';
    return appPerf.run('People', kind, renderPeopleWithDiagnosticsBody);
}

function renderPeopleWithDiagnosticsBody()
{
    appNavigationObserve();
    const projectId = currentProjectId();

    workspace.classList.remove(
        'no-sidebar'
    );

    sidebar.innerHTML = '';

    if (state.peopleView === 'profile')
    {
        const context = acquireProjectReadModel(projectId);
        const person = selectedPeoplePerson(projectPeopleIndex(context).eligibleById);
        if (person)
        {
            clearPeopleSelection();
            renderPeopleSidebar(true);
            const displayQuery = toPeopleDisplayRecord(person);
            renderPeopleProfile({
                ...displayQuery,
                name: peopleDisplayPersonName(person) || displayQuery.name,
                first: peopleDisplayPersonSegment(person, 'first', person.names?.first || '') || displayQuery.first,
                birthPlace: peopleDisplayPlaceEvent('person', person, 'birth.placeText', person.birth?.placeId, displayQuery.birthPlace),
                deathPlace: peopleDisplayPlaceEvent('person', person, 'death.placeText', person.death?.placeId, displayQuery.deathPlace)
            }, person, context);
            return;
        }
        state.peopleView = 'directory';
    }

    const perfTrace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('People');
    if (state.peopleSide === 'review')
    {
        main.classList.remove('people-profile-main');
        renderPeopleSidebar(peopleProjectHasPeople());
        return renderPeopleReviewCenter(perfTrace);
    }
    if (state.peopleSide === 'relationships')
    {
        main.classList.remove('people-profile-main');
        renderPeopleSidebar(peopleProjectHasPeople());
        return renderPeopleRelationshipView();
    }

    const { peopleById, records } = peopleDirectoryContext(projectId);
    if (perfTrace) appPerf.count(perfTrace, 'projectPeople', records.length);
    const selected = selectedPeoplePerson(peopleById);
    prunePeopleSelection(peopleById);

    main.classList.remove(
        'people-profile-main'
    );

    const hasProjectPeople = peopleById.size > 0;
    renderPeopleSidebar(hasProjectPeople);

    /*
      * filteredPeople() returns the complete filtered and sorted
      * result. Pagination is deliberately applied afterward.
      */
    const filteredRows =
        filteredPeople(records);

    syncPeoplePaginationQuery();

    const pagination =
        getPeoplePagination(
            filteredRows.length
        );

    const detailStarted = perfTrace ? appPerf.now() : 0;
    const visibleRows = filteredRows
        .slice(pagination.startIndex, pagination.endIndex)
        .map(record =>
        {
            const central = peopleById.get(record.id);
            const display = toPeopleDisplayRecord(central, record);
            return {
                ...display,
                deathPlace: peopleDisplayPlaceEvent('person', central, 'death.placeText', central?.death?.placeId, display.deathPlace)
            };
        });
    if (perfTrace)
    {
        appPerf.span(perfTrace, 'detail', appPerf.now() - detailStarted);
        appPerf.count(perfTrace, 'recordsPrepared', visibleRows.length);
        appPerf.count(perfTrace, 'recordsRendered', visibleRows.length);
    }
    const markupStarted = perfTrace ? appPerf.now() : 0;

    const markup = `
        <div
          class="
            people-layout
            ${
                !hasProjectPeople
                    ? 'no-preview'
                    : state.peoplePreviewCollapsed
                    ? 'preview-collapsed'
                    : ''
            }
          "
>

          <section
            class="people-content"
            aria-label="${escapeHtml(peopleText('directory.title'))}">

            ${renderPeopleDirectoryControls()}

            <div
              class="people-table-wrap ${!filteredRows.length ? 'is-empty' : ''}">
              ${renderPeopleTable(
                    visibleRows, peopleById
                )}
              ${renderPeopleMobileList(visibleRows)}
              ${!filteredRows.length ? `<section class="people-directory-empty" aria-labelledby="peopleEmptyTitle">${!hasProjectPeople ? `<div class="tree-empty-state-card"><div class="tree-empty-state-icon" aria-hidden="true">${icon.tree}</div><h1 id="peopleEmptyTitle">${escapeHtml(peopleText('directory.startTreeTitle'))}</h1><p>${escapeHtml(peopleText('directory.startTreeBody'))}</p><button class="button primary" type="button" data-people-add-first>${icon.plus}${escapeHtml(peopleText('directory.addFirstPerson'))}</button></div>` : renderPeopleNoResults()}</section>` : ''}
            </div>

            ${renderPeopleTableFooter(
                pagination
            )}
          </section>

          ${hasProjectPeople ? renderPersonSidebar(
                selected?.id,
                'people'
            ) : ''}
        </div>
      `;

    if (perfTrace) appPerf.span(perfTrace, 'markup', appPerf.now() - markupStarted);
    const domStarted = perfTrace ? appPerf.now() : 0;
    replaceSharedSearchMarkup(main, markup);
    if (perfTrace) appPerf.span(perfTrace, 'dom', appPerf.now() - domStarted);
    bindPeopleControls(
        visibleRows
    );
}

function renderPeopleSidebar(profileAvailable)
{
    sidebar.innerHTML = renderPeopleSidebarInner(profileAvailable);
    bindPeopleSidebar(sidebar);
}

function renderPeopleSidebarInner(profileAvailable = peopleProjectHasPeople())
{
    const savedViewsMarkup = peopleProjectSavedViews().map(view =>
    {
        const isActive = state.peopleSavedViewId === view.id;
        const viewLabel = peopleSavedViewText(view, 'name');

        return `<div class="people-saved-filter-row ${isActive ? 'active' : ''}">
          <button
            class="people-saved-filter-main"
            type="button"
            data-saved-view="${escapeHtml(view.id)}"
            title="${escapeHtml(viewLabel)}">
            ${icon.folder}
            <span class="people-saved-filter-name" data-user-content>${escapeHtml(viewLabel)}</span>
          </button>

          <button
            class="more-button people-saved-filter-more"
            type="button"
            data-saved-view-menu="${escapeHtml(view.id)}"
            aria-label="${escapeHtml(`${peopleText('common.actionsFor')} ${viewLabel}`)}"
            aria-haspopup="menu">
            ${icon.more}
          </button>
        </div>`;
    }).join('');

    return `<div>
          <div class="side-section-title">${escapeHtml(peopleText('directory.navigation'))}</div>

          <div class="side-nav">
            <button
              class="side-link ${state.peopleView !== 'profile' && state.peopleSide === 'people' ? 'active' : ''}"
              type="button"
              data-people-side="people">
              ${icon.peoplegroup}
              <span>${escapeHtml(peopleText('common.people'))}</span>
            </button>

            <button
              class="side-link ${state.peopleView === 'profile' ? 'active' : ''} ${profileAvailable ? '' : 'people-nav-unavailable'}"
              type="button"
              data-open-profile
              ${profileAvailable ? '' : 'disabled'}>
              ${icon.profile}
              <span>${escapeHtml(peopleText('directory.profile'))}</span>
            </button>

            ${(() =>
            {
                const snap = getProjectInsightsSnapshot(currentProjectId(), { scheduleIfMissing: true });
                const badgeText = !snap || snap.status === 'idle' ? ''
                    : snap.status === 'scanning' && !snap.rawFindings.length ? '…'
                    : snap.counts.active > 0 ? String(snap.counts.active) : '';
                return `<button
              class="side-link ${state.peopleView !== 'profile' && state.peopleSide === 'review' ? 'active' : ''}"
              type="button"
              data-people-side="review">
              ${icon.search}
              <span>${escapeHtml(peopleText('directory.reviewCenter'))}</span>
              <span class="side-nav-review-count" data-people-review-badge ${badgeText ? '' : 'hidden'}>${escapeHtml(badgeText)}</span>
            </button>`;
            })()}

            <button
              class="side-link ${state.peopleView !== 'profile' && state.peopleSide === 'relationships' ? 'active' : ''}"
              type="button"
              data-people-side="relationships">
              ${icon.kinship}
              <span>${escapeHtml(peopleText('relationshipDiagram.viewTitle'))}</span>
            </button>

            <button
              class="side-link people-nav-unavailable"
              type="button"
              data-placeholder-view="Statistics">
              ${icon.grid}
              <span>${escapeHtml(peopleText('directory.statistics'))}</span>
            </button>
          </div>
        </div>

        <div>
          <div class="side-section-title with-add">
            <span>${escapeHtml(peopleText('directory.savedFilters'))}</span>

            <button
              class="side-add-button"
              type="button"
              id="peopleSidebarSaveView"
              aria-label="${escapeHtml(peopleText('directory.createSavedFilter'))}">
              ${icon.plus}
            </button>
          </div>

          <div class="side-nav">
            ${savedViewsMarkup || `<p class="places-sidebar-empty">${escapeHtml(peopleText('directory.noSavedFilters'))}</p>`}
          </div>
        </div>`;
}

function peopleTableColumnValue(key, row, person, familyIndex)
{
    switch (key)
    {
        case 'living':
            return row.living === 'Living'
                ? peopleText('common.living')
                : row.living === 'Deceased'
                    ? peopleText('common.deceased')
                    : row.living === 'Unknown'
                        ? peopleText('common.unknown')
                        : row.living;
        case 'gender':
            return peopleText(row.gender === 'female' ? 'common.female' : row.gender === 'male' ? 'common.male' : 'common.unknown', { defaultValue: row.gender === 'female' ? 'Female' : row.gender === 'male' ? 'Male' : 'Unknown' });
        case 'middle': return peopleDisplayPersonSegment(person, 'middle', person?.names?.middle || '');
        case 'maiden': return peopleDisplayPersonSegment(person, 'maiden', person?.names?.maiden || '');
        case 'religion': return personAttributeByTag(person, 'RELI')?.value;
        case 'age':
            if (row.living === 'Deceased') return genealogyAgeRange(person?.birth, person?.death || null);
            return row.living === 'Living' ? genealogyAgeRange(person?.birth) : null;
        case 'baptismDate': return formatGenealogyDateLabel(personEventByTag(person, 'BAPM')?.date);
        case 'baptismPlace':
        {
            const bapm = personEventByTag(person, 'BAPM');
            return bapm
                ? peopleDisplayPlaceEvent(
                    'person',
                    person,
                    bapm.id ? `events.${bapm.id}.placeText` : '',
                    bapm.placeId,
                    cleanEditFieldValue(bapm.placeText)
                )
                : '';
        }
        case 'burialPlace':
        {
            const burial = resolvePersonBurialRecord(person);
            if (burial?.ambiguous)
            {
                return [...new Set((burial.displayPlaces || [])
                    .map(item =>
                    {
                        const raw = placeInputDisplayValue(item.placeId, item.placeText);
                        return peopleDisplayPlaceEvent(
                            'person',
                            person,
                            item.id ? `events.${item.id}.placeText` : '',
                            item.placeId,
                            raw
                        );
                    })
                    .filter(Boolean))].join('; ');
            }
            const buri = personEventByTag(person, 'BURI');
            const rawBurial = formatPersonBurialPlaceValue(person);
            return buri && (buri.placeId || buri.placeText)
                ? (peopleDisplayPlaceEvent(
                    'person',
                    person,
                    buri.id ? `events.${buri.id}.placeText` : '',
                    buri.placeId,
                    rawBurial
                ) || rawBurial)
                : rawBurial;
        }
        case 'causeOfDeath': return person?.death?.cause;
        case 'relationship': return formatKinshipLabel(row.relation);
        case 'children': return getChildren(row.id, familyIndex).length;
        case 'created': return formatProjectDate(row.createdAt, '');
        case 'updated': return formatProjectDate(row.updatedAt, row.updated || '');
        default: return row[key];
    }
}

const PEOPLE_USER_CONTENT_COLUMNS = new Set([
    'birthPlace', 'deathPlace', 'middle', 'maiden', 'religion', 'baptismPlace', 'burialPlace', 'causeOfDeath'
]);

function renderPeopleTable(rows, peopleById)
{
    const columns = state.peopleVisibleColumns ?? defaultPeopleColumns;
    const enabledColumns = peopleColumns.filter(([key]) => columns[key]);
    const familyIndex = columns.children && rows.length ? projectFamilyIndex(acquireProjectReadModel(currentProjectId())) : null;
    const selectedIds = peopleSelectedIdSet();
    const headers = [
        `<th class="people-select-column"><input class="people-select-checkbox" type="checkbox" data-people-select-visible aria-label="${escapeHtml(peopleText('directory.selectAllVisible'))}" ${rows.length ? '' : 'disabled'}></th>`,
        `<th>${escapeHtml(peopleText('common.name'))}</th>`,
        ...enabledColumns.map(([key, label, width]) =>
        {
            const headerLabel = peopleText(`directory.columnHeaders.${key}`, { defaultValue: label });
            return `<th data-people-table-column="${key}" style="width:${width}px" title="${escapeHtml(headerLabel)}">${escapeHtml(headerLabel)}</th>`;
        }),
        `<th class="people-actions-column"><span class="sr-only">${escapeHtml(peopleText('common.actions'))}</span></th>`
    ].join('');
    return `<table class="people-table" style="min-width:${peopleTableMinimumWidth(columns)}px"><thead><tr>${headers}</tr></thead><tbody>
        ${rows.map(person =>
        {
            const isPreviewed = person.id === state.selectedPeopleId;
            const isSelected = selectedIds.has(person.id);
            const central = peopleById.get(person.id);
            const relationText = formatKinshipLabel(person.relation);
            const relationDetail = formatKinshipChain(person.relation) || relationText;
            const rowClasses = [isPreviewed ? 'is-previewed' : '', isSelected ? 'is-selected' : ''].filter(Boolean).join(' ');
            return `
            <tr
              class="${escapeHtml(
                    rowClasses
                )}"
              data-people-row="${escapeHtml(
                    person.id
                )}"
              ${
                    isPreviewed
                        ? 'aria-current="true"'
                        : ''
                }
              tabindex="0">
            <td class="people-select-column">
            <input class="people-select-checkbox" type="checkbox" data-people-select-id="${escapeHtml(person.id)}" aria-label="${escapeHtml(`${peopleText('directory.select')} ${person.name}`)}" ${isSelected ? 'checked' : ''}></td>
            <td>
              <div class="person-cell">
                ${renderPersonAvatar(
                    person,
                    'small-avatar'
                )}

                <div class="person-cell-copy">
                  <strong data-user-content title="${escapeHtml(person.name)}">
                    ${escapeHtml(person.name)}
                  </strong>

                  <span title="${escapeHtml(relationDetail)}">
                    ${escapeHtml(relationText)}
                  </span>
                </div>
              </div>
            </td>
            ${enabledColumns.map(([key]) =>
            {
                const value = peopleTableColumnValue(key, person, central, familyIndex);
                const display = escapeHtml(value === '' || value == null ? '—' : String(value));
                const userContentAttr = PEOPLE_USER_CONTENT_COLUMNS.has(key) ? ' data-user-content' : '';
                const title = key === 'relationship' ? escapeHtml(relationDetail) || display : display;
                return `<td data-people-table-column="${key}"${userContentAttr} title="${title}">${display}</td>`;
            }).join('')}
            <td class="people-actions-column"><button class="more-button people-row-action" type="button" aria-label="${escapeHtml(`${peopleText('common.actionsFor')} ${person.name}`)}" aria-haspopup="menu" aria-expanded="false" data-people-row-menu="${escapeHtml(person.id)}">${icon.more}</button></td></tr>`;
        }).join('')}
      </tbody></table>`;
}

function renderPeopleMobileList(rows)
{
    const selectedIds = peopleSelectedIdSet();
    return `<div class="people-mobile-list" aria-label="${escapeHtml(peopleText('common.people'))}">
        <label class="people-mobile-select-all"><input class="people-select-checkbox" type="checkbox" data-people-select-visible aria-label="${escapeHtml(peopleText('directory.selectAllVisible'))}"><span>${escapeHtml(peopleText('directory.selectAllVisible'))}</span></label>
        ${rows.map(person =>
        {
            const relationText = formatKinshipLabel(person.relation);
            const livingText = peopleLivingStatusLabel(person.living) || person.living;
            return `<article class="people-mobile-row ${person.id === state.selectedPeopleId ? 'is-previewed' : ''} ${selectedIds.has(person.id) ? 'is-selected' : ''}" data-people-row="${escapeHtml(person.id)}" tabindex="0" ${person.id === state.selectedPeopleId ? 'aria-current="true"' : ''}>
            <input class="people-select-checkbox" type="checkbox" data-people-select-id="${escapeHtml(person.id)}" aria-label="${escapeHtml(`${peopleText('directory.select')} ${person.name}`)}" ${selectedIds.has(person.id) ? 'checked' : ''}>
            ${renderPersonAvatar(person, 'small-avatar')}
            <div class="people-mobile-copy">
                <strong data-user-content>${escapeHtml(person.name)}</strong>
                <span>${escapeHtml([relationText, livingText].filter(Boolean).join(' · '))}</span>
                <small>${escapeHtml([person.birth, person.death].filter(Boolean).join(' – '))}</small>
            </div>
            <button class="more-button people-row-action" type="button" data-people-row-menu="${escapeHtml(person.id)}" aria-label="${escapeHtml(`${peopleText('common.actionsFor')} ${person.name}`)}" aria-haspopup="menu">${icon.more}</button>
            <button class="people-mobile-profile" type="button" data-people-open-profile="${escapeHtml(person.id)}">${escapeHtml(peopleText('directory.viewProfile'))}${icon.chevron}</button>
        </article>`;
        }).join('')}
    </div>`;
}

