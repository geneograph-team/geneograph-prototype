const PROFILE_CARD_SECTIONS = Object.freeze([
    Object.freeze({
        id: 'main',
        label: 'Main information'
    }),
    Object.freeze({
        id: 'education',
        label: 'Education'
    }),
    Object.freeze({
        id: 'work',
        label: 'Work'
    }),
    Object.freeze({
        id: 'other',
        label: 'Other'
    })
]);

function normalizeProfileCardSection(value)
{
    return PROFILE_CARD_SECTIONS.some(
        section => section.id === value
    )
        ? value
        : 'main';
}

function renderProfileHeroName(person, centralPerson)
{
    const owner = centralPerson || person;
    const names = owner?.names;
    const maiden = normalizeNameSegment(
        peopleDisplayPersonSegment(owner, 'maiden', names?.maiden)
    );

    if (!maiden)
    {
        return escapeHtml(peopleDisplayPersonName(owner) || person.name);
    }

    const mainName = [
        peopleDisplayPersonSegment(owner, 'prefix', names.prefix),
        peopleDisplayPersonSegment(owner, 'first', names.first),
        peopleDisplayPersonSegment(owner, 'middle', names.middle),
        peopleDisplayPersonSegment(owner, 'last', names.last)
    ]
        .map(normalizeNameSegment)
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ');

    const suffix = normalizeNameSegment(
        peopleDisplayPersonSegment(owner, 'suffix', names.suffix)
    );

    return [
        mainName ? escapeHtml(mainName) : '',
        `<span class="profile-hero-maiden">(${escapeHtml(maiden)})</span>`,
        suffix ? escapeHtml(suffix) : ''
    ].filter(Boolean).join(' ');
}

function renderPeopleProfile(person, centralPerson, context)
{
    main.classList.add('people-profile-main');

    state.peopleProfileEditTab =
        normalizeProfileCardSection(
            state.peopleProfileEditTab
        );

    // Match chip placement to the life facts actually rendered.
    const hasDeathLifeRow =
        peopleHeroLifeSummaryItems(person).length > 1;

    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('People');
    const evidenceStarted = trace ? appPerf.now() : 0;
    const events = getEventsForPerson(person.id);
    const eventPlaces = getProfileConnectedPlaces(centralPerson, events);
    const connected = profileConnectedRecords(centralPerson, eventPlaces);
    const placeCount = eventPlaces.length;
    const eventCount = events.length;
    const sourceCount = connected.sources.length;
    if (trace)
    {
        appPerf.span(trace, 'evidence', appPerf.now() - evidenceStarted);
        appPerf.count(trace, 'recordsPrepared', 1);
    }
    const markupStarted = trace ? appPerf.now() : 0;

    const markup = `
        <div class="person-profile">
          <header class="profile-hero profile-command-hero">
            <div class="profile-hero-content${hasDeathLifeRow ? ' profile-hero-content--with-death' : ''}">
              ${renderEditablePersonAvatar(
                    person,
                    'profile-hero-photo'
                )}

              <div class="profile-hero-copy">
                <h1 data-user-content>
                  ${renderProfileHeroName(person, centralPerson)}
                </h1>

                ${renderPeopleRelationshipLine(person.id, 'profile-hero-relationship')}
              </div>

              ${renderPeopleHeroLifeSummary(
                    person,
                    {
                        includeBirthPlace: true,
                        includeDeathPlace: true,
                        showEventIcons: true
                    }
                )}

              <div
                class="
                  app-chip-row
                  app-chip-row--on-accent
                  person-profile-chips
                  profile-hero-tags
                ">

                ${renderLivingStatusChip(
                    person.living
                )}

                <span
                  class="
                    app-chip
                    app-chip--photos
                  "
>
                  ${escapeHtml(peopleText('profile.photosCount', { count: connected.photos.length }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--files
                  "
>
                  ${escapeHtml(peopleText('profile.filesCount', { count: connected.archive.length }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--notes
                  "
>
                  ${escapeHtml(peopleText('profile.notesCount', { count: connected.notes.length }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--places
                  "
>
                  ${escapeHtml(peopleText('profile.placesCount', { count: placeCount }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--events
                  "
>
                  ${escapeHtml(peopleText('profile.eventsCount', { count: eventCount }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--sources
                  "
>
                  ${escapeHtml(peopleText('profile.sourcesCount', { count: sourceCount }))}
                </span>
              </div>
            </div>

            <div class="profile-hero-actions">
              <button class="button primary" type="button" id="profileEditButton">
                ${icon.edit}
                ${escapeHtml(peopleText('profile.editProfile'))}
              </button>

              <button
                class="button secondary control-icon-button profile-hero-more-actions"
                type="button"
                id="profileMoreActions"
                aria-label="${escapeHtml(peopleText('profile.moreActions'))}"
                title="${escapeHtml(peopleText('profile.moreActions'))}"
                aria-haspopup="menu"
                aria-expanded="false">

                ${icon.more}
              </button>
            </div>
          </header>

          <div class="person-profile__top">
            ${renderProfileCard(person)}

            <div class="profile-family-slot">
              ${renderProfileFamilyHub(person, projectFamilyIndex(context))}
            </div>
          </div>

          <div class="person-profile__bottom">
            ${renderProfileConnectedCube(centralPerson, connected)}
            ${renderProfileCompactTimeline(person, sortTimelineEvents(events))}
          </div>
        </div>
      `;

    if (trace) appPerf.span(trace, 'markup', appPerf.now() - markupStarted);
    const domStarted = trace ? appPerf.now() : 0;
    main.innerHTML = markup;
    if (trace) appPerf.span(trace, 'dom', appPerf.now() - domStarted);
    bindPeopleProfileControls(person);
}

function splitProfileName(person)
{
    const centralPerson = getPerson(person?.id);
    const names = centralPerson?.names || {};

    return {
        first: normalizeNameSegment(
            names.first ?? person?.first ?? ''
        ),

        patronym: normalizeNameSegment(
            names.middle ?? ''
        ),

        surname: normalizeNameSegment(
            names.last ?? person?.surname ?? ''
        )
    };
}

function renderProfileInfoRow(label, value, { fullValue = false, userContent = false, multiline = false } = {})
{
    const tooltip = fullValue && value !== '-'
        ? ` tabindex="0" title="${escapeHtml(value)}"`
        : '';
    const attributes = value === '-' ? ' class="profile-info-placeholder"' : tooltip;
    return `
        <div class="profile-info-row${multiline ? ' profile-info-row-multiline' : ''}">
          <span>${escapeHtml(label)}</span>
          <strong${attributes}${userContent ? ' data-user-content' : ''}>${escapeHtml(value)}</strong>
        </div>
      `;
}

function renderProfileInfoRowRaw(label, html)
{
    return `
        <div class="profile-info-row">
          <span>${escapeHtml(label)}</span>
          <strong>${html}</strong>
        </div>
      `;
}

function renderProfileStatusValue(status)
{
    const safeStatus = status || 'Unknown';
    const label = safeStatus === 'Living'
        ? peopleText('common.living')
        : safeStatus === 'Deceased'
            ? peopleText('common.deceased')
            : peopleText('common.unknown');

    return `
        <span class="profile-status-inline">
          <span
            class="
              add-person-status-dot
              ${statusDotClass(safeStatus)}
            "
            aria-hidden="true">
          </span>

          ${escapeHtml(label)}
        </span>
      `;
}

function renderProfileCard(person)
{
    if (profileFactPersonId !== person.id)
    {
        profileFactPersonId = person.id;
        profileFactRecordIds.clear();
    }
    const activeSection = normalizeProfileCardSection(state.peopleProfileEditTab);

    return `
        <article class="profile-card profile-full-card" data-profile-card-root>
          <h3>
            <span class="section-title">${icon.people} ${escapeHtml(peopleText('directory.profile'))}</span>
            <button class="panel-action profile-connected-action" type="button" data-profile-add-fact>
              ${icon.plus}<span>${escapeHtml(peopleText('profile.addFact'))}</span>
            </button>
          </h3>
          <div class="profile-card-body">
            ${renderProfileCardTabs(activeSection)}
            ${renderProfileCardPanels(person, activeSection)}
          </div>
        </article>
      `;
}

function renderProfileReadOnlyPanelContent(
    person,
    sectionId
)
{
    const activeSection =
        normalizeProfileCardSection(sectionId);

    const name = splitProfileName(person);
    const details = peopleProfileDetailsFor(person);

    const isDeceased =
        person.living === 'Deceased';

    const isFemale =
        person.gender === 'female';

    const centralPerson = getPerson(person.id);

    const birthLabel =
        formatGenealogyDateLabel(
            centralPerson?.birth || person.birth
        );

    const deathLabel =
        formatGenealogyDateLabel(
            centralPerson?.death || person.death
        );

    const birthPlaceDisplay = peopleDisplayPlaceEvent(
        'person',
        centralPerson || person,
        'birth.placeText',
        centralPerson?.birth?.placeId || person.birthPlaceId,
        person.birthPlace || ''
    );

    const deathPlaceDisplay = peopleDisplayPlaceEvent(
        'person',
        centralPerson || person,
        'death.placeText',
        centralPerson?.death?.placeId,
        cleanEditFieldValue(person.deathPlace)
    );

    const bapm = personEventByTag(centralPerson, 'BAPM');
    const baptismPlaceDisplay = bapm
        ? peopleDisplayPlaceEvent(
            'person',
            centralPerson,
            bapm.id ? `events.${bapm.id}.placeText` : '',
            bapm.placeId,
            cleanEditFieldValue(details.baptismPlace)
        )
        : cleanEditFieldValue(details.baptismPlace);

    const buri = personEventByTag(centralPerson, 'BURI');
    const burialPlaceDisplay = buri && (buri.placeId || buri.placeText)
        ? (peopleDisplayPlaceEvent(
            'person',
            centralPerson,
            buri.id ? `events.${buri.id}.placeText` : '',
            buri.placeId,
            cleanEditFieldValue(details.burialPlace)
        ) || cleanEditFieldValue(details.burialPlace))
        : cleanEditFieldValue(details.burialPlace);

    if (activeSection === 'education' || activeSection === 'work')
    {
        return renderRepeatableFactReadOnly(centralPerson, activeSection === 'education' ? 'EDUC' : 'OCCU');
    }

    if (activeSection === 'other')
    {
        return renderRepeatableFactReadOnly(centralPerson, 'FACT');
    }

    const religion = normalizeReligionValue(details.religion);
    const isStandardReligion = RELIGION_VALUES.includes(religion);
    const religionDisplay = religion === DEFAULT_RELIGION
        ? ''
        : isStandardReligion
            ? peopleText(`facts.religions.${religion.toLowerCase()}`, { defaultValue: religion })
            : religion;
    const additionalRows = [
        [peopleText('facts.alternativeNames'), details.alternativeNames, { fullValue: true, userContent: true }],
        [peopleText('facts.religion'), religionDisplay, isStandardReligion ? {} : { fullValue: true, userContent: true }],
        [peopleText('profile.baptismDate'), profileDetailDateLabel(details.baptismDate, '')],
        [peopleText('facts.baptismPlace'), baptismPlaceDisplay, { fullValue: true, userContent: true }]
    ].filter(([, value]) => value);

    const firstDisplay = peopleDisplayPersonSegment(centralPerson, 'first', name.first) || '-';
    const lastDisplay = peopleDisplayPersonSegment(centralPerson, 'last', name.surname) || '-';
    const patronymDisplay = peopleDisplayPersonSegment(centralPerson, 'middle', name.patronym) || '-';
    const maidenDisplay = peopleDisplayPersonSegment(centralPerson, 'maiden', details.maidenName) || '-';
    const prefixDisplay = peopleDisplayPersonSegment(centralPerson, 'prefix', details.prefix) || '-';
    const suffixDisplay = peopleDisplayPersonSegment(centralPerson, 'suffix', details.suffix) || '-';
    const genderLabel = isFemale
        ? peopleText('common.female')
        : person.gender === 'male'
            ? peopleText('common.male')
            : peopleText('common.unknown');

    return `
        <div
          class="
            profile-readonly-grid
            profile-readonly-grid-tabbed
            main
          ">

          <section class="profile-info-block">
            <h4>${escapeHtml(peopleText('profile.identity'))}</h4>
            ${renderProfileInfoRow(
                peopleText('common.gender'),
                genderLabel
            )}
            ${renderProfileInfoRow(
                peopleText('editor.firstName'),
                firstDisplay, { fullValue: true, userContent: true }
            )}

            ${renderProfileInfoRow(
                peopleText('editor.lastName'),
                lastDisplay, { fullValue: true, userContent: true }
            )}

            ${renderProfileInfoRow(
                peopleText('profile.patronym'),
                patronymDisplay, { fullValue: true, userContent: true }
            )}

            ${isFemale
                ? renderProfileInfoRow(
                    peopleText('editor.maidenName'),
                    maidenDisplay, { fullValue: true, userContent: true }
                )
                : ''}

            ${renderProfileInfoRow(
                peopleText('facts.prefix'),
                prefixDisplay, { fullValue: true, userContent: true }
            )}

            ${renderProfileInfoRow(
                peopleText('facts.suffix'),
                suffixDisplay, { fullValue: true, userContent: true }
            )}
          </section>

          <section class="profile-info-block">
            <h4>${escapeHtml(peopleText('profile.vitalRecords'))}</h4>

            ${renderProfileInfoRowRaw(
                peopleText('profile.livingStatus'),
                renderProfileStatusValue(
                    person.living || 'Unknown'
                )
            )}
            
            ${renderProfileInfoRow(
                peopleText('profile.birthDate'),
                birthLabel || '-'
            )}

            ${renderProfileInfoRow(
                peopleText('common.birthPlace'),
                birthPlaceDisplay || '-', { fullValue: true, userContent: true }
            )}

            ${isDeceased
                ? `
                ${renderProfileInfoRow(
                    peopleText('profile.deathDate'),
                    deathLabel || '-'
                )}

                ${renderProfileInfoRow(
                    peopleText('common.deathPlace'),
                    deathPlaceDisplay || '-', { fullValue: true, userContent: true }
                )}

                ${renderProfileInfoRow(
                    peopleText('profile.deathReason'),
                    details.deathReason || '-', { fullValue: true, userContent: true }
                )}

                ${renderProfileInfoRow(
                    peopleText('facts.burialPlace'),
                    burialPlaceDisplay || '-', { fullValue: true, userContent: true }
                )}
              `
                : ''}
          </section>

          <section class="profile-info-block">
            <h4>${escapeHtml(peopleText('profile.additionalInformation'))}</h4>
            ${additionalRows.length
                ? additionalRows.map(([label, value, options]) => renderProfileInfoRow(label, value, options)).join('')
                : `<p class="panel-muted">${escapeHtml(peopleText('profile.notRecorded'))}</p>`}
          </section>
        </div>
      `;
}

function renderProfileCardTabs(activeSection)
{
    const active =
        normalizeProfileCardSection(activeSection);
    const sectionKeyMap = {
        main: 'mainInformation',
        education: 'education',
        work: 'work',
        other: 'other'
    };

    return `
        <div
          class="profile-card-tabs"
          role="tablist"
          aria-label="${escapeHtml(peopleText('profile.cardSectionsLabel'))}">

          ${PROFILE_CARD_SECTIONS.map(section =>
            {
                const isActive =
                    section.id === active;

                const tabId =
                    `profile-card-tab-${section.id}`;

                const panelId =
                    `profile-card-panel-${section.id}`;

                return `
              <button
                class="
                  profile-card-tab
                  ${isActive ? 'active' : ''}
                "
                id="${escapeHtml(tabId)}"
                type="button"
                role="tab"
                aria-selected="${
                    isActive ? 'true' : 'false'
                }"
                aria-controls="${escapeHtml(panelId)}"
                tabindex="${isActive ? '0' : '-1'}"
                data-profile-card-tab="${
                    escapeHtml(section.id)
                }">
                ${escapeHtml(peopleText(`profile.${sectionKeyMap[section.id] || 'mainInformation'}`, { defaultValue: section.label }))}
              </button>
            `;
            }).join('')}
        </div>
      `;
}

function renderProfileCardPanels(person, activeSection)
{
    const active =
        normalizeProfileCardSection(activeSection);

    return `
        <div class="profile-card-panel-stack">
          ${PROFILE_CARD_SECTIONS.map(section =>
            {
                const isActive =
                    section.id === active;

                const tabId =
                    `profile-card-tab-${section.id}`;

                const panelId =
                    `profile-card-panel-${section.id}`;

                const content = renderProfileReadOnlyPanelContent(person, section.id);

                return `
              <section
                class="
                  profile-card-panel
                  ${isActive ? 'active' : ''}
                "
                id="${escapeHtml(panelId)}"
                role="tabpanel"
                aria-labelledby="${escapeHtml(tabId)}"
                aria-hidden="${
                    isActive ? 'false' : 'true'
                }"
                data-profile-card-panel="${
                    escapeHtml(section.id)
                }"
                ${isActive ? '' : 'inert'}>
                ${content}
              </section>
            `;
            }).join('')}
        </div>
      `;
}

// Event titles display like the timeline: projected titles through the
// catalog, sample titles through their owner, authored titles verbatim.
function profileConnectedPlaceEventLabel(event, personId)
{
    return cleanEditFieldValue(event?.title ? timelineEventTitle(event, personId) : event?.type)
        || peopleText('profile.event');
}

function profileConnectedPlaceMeta(events, personId)
{
    const labels = [...new Set(events.map(event => profileConnectedPlaceEventLabel(event, personId)).filter(Boolean))];

    const visibleLabels =
        labels.slice(0, 2);

    const remainingCount =
        labels.length
        - visibleLabels.length;

    return [
        visibleLabels.join(' · '),

        remainingCount > 0
            ? `+${remainingCount} ${peopleText('common.more')}`
            : ''
    ]
        .filter(Boolean)
        .join(' · ')
        || peopleText('profile.linkedEvent');
}

function getProfileConnectedPlaces(person, events = getEventsForPerson(person.id))
{
    const groupedPlaces =
        new Map();

    events
        .forEach(event =>
        {
            if (
                event?.projectId
              !== person.projectId
              || !Array.isArray(event.personIds)
            )
            {
                return;
            }

            const place =
                getPlace(event.placeId);

            if (
                !place
            || place.projectId
              !== person.projectId
            )
            {
                return;
            }

            const existing =
                groupedPlaces.get(place.id)
            || {
                id: place.id,
                place,
                events: [],
                sortValue:
                Number.POSITIVE_INFINITY
            };

            existing.events.push(event);

            existing.sortValue =
                Math.min(
                    existing.sortValue,
                    parseTimelineSortValue(
                        event
                    )
                );

            groupedPlaces.set(
                place.id,
                existing
            );
        });

    return [
        ...groupedPlaces.values()
    ]
        .map(group => ({
            id: group.place.id,
            events: group.events,

            title:
            peopleDisplayPlaceEvent(
                'place',
                group.place,
                'name',
                group.place?.id || '',
                group.place?.name || placeDisplayText(group.place)
            )
            || peopleText('common.unnamedPlace'),

            meta:
            profileConnectedPlaceMeta(
                group.events,
                person.id
            ),

            hasCoordinates:
            placeHasCoordinates(
                group.place
            ),

            sortValue:
            group.sortValue
        }))
        .sort(
            (first, second) =>
                first.sortValue
              - second.sortValue
            || first.title.localeCompare(
                second.title
            )
        );
}

const profileConnectedCategories = [
    ['photos', 'Photos', 'image', 'Add photos', 'add-photos'],
    ['archive', 'Archive', 'archive', 'Add files', 'add-files'],
    ['notes', 'Notes', 'note', 'Add note', 'add-note'],
    ['places', 'Places', 'mapPin'],
    ['sources', 'Sources', 'archive', 'Add sources', 'add-sources']
];
const profileConnectedPageSize = 8;
let profileConnectedView;
let profileConnectedResizeObserver;

function profileConnectedRecords(person, eventPlaces = getProfileConnectedPlaces(person))
{
    const albums = getProjectAlbums(person.projectId);
    const places = eventPlaces.map(item => ({ ...item, record: getPlace(item.id), personId: person.id }));
    const knownPlaces = new Set(places.map(item => item.id));
    const placeFields = [person.birth, person.death, ...(person.attributes || []), ...(person.events || [])];
    for (const place of sampleData.places || [])
    {
        if (place.projectId !== person.projectId || knownPlaces.has(place.id)) continue;
        if (!placeFields.some(field => recordHasPlaceReference(field, place.id))) continue;
        places.push({
            id: place.id,
            record: place,
            title: peopleDisplayPlaceEvent('place', place, 'name', place.id, place.name || placeDisplayText(place)) || peopleText('common.unnamedPlace'),
            meta: placeCountry(place),
            events: []
        });
    }
    return {
        photos: getPhotosForPerson(person.id).map(photo => ({
            id: photo.id, record: photo, title: photoDisplayTitle(photo) || peopleText('profile.photo'),
            date: formatPhotoDate(photo),
            albumNames: albums.filter(album => (photo.albumIds || []).includes(album.id)).map(album => albumDisplayField(album, 'name'))
        })),
        archive: getArchiveFilesForPerson(person.id).map(file => ({
            id: file.id, record: file, title: archiveFileDisplayField(file, 'name'), meta: connectedFileMeta(file)
        })),
        notes: getNotesForPerson(person.id).map(note => ({
            id: note.id, record: note, title: noteDisplayTitle(note), meta: formatProjectDate(note.updatedAt || note.createdAt, '')
        })),
        places,
        sources: sourcesForTarget('person', person.id, person.projectId).map(source => ({
            id: source.id, record: source, title: archiveSourceDisplayTitle(source), meta: connectedSourceDetailMeta(source)
        }))
    };
}

function profileConnectedSelection(person, records)
{
    if (profileConnectedView?.personId !== person.id || profileConnectedView.projectId !== person.projectId)
    {
        profileConnectedView = { personId: person.id, projectId: person.projectId, expanded: new Set(), limits: {}, kind: '', id: '', index: 0 };
    }
    const view = profileConnectedView;
    const kind = records[view.kind]?.length ? view.kind : profileConnectedCategories.find(([key]) => records[key].length)?.[0];
    if (!kind)
    {
        view.kind = '';
        view.id = '';
        return view;
    }
    const categoryChanged = kind !== view.kind;
    const index = records[kind].findIndex(item => item.id === view.id);
    view.index = index >= 0 ? index : Math.min(categoryChanged ? 0 : view.index, records[kind].length - 1);
    view.kind = kind;
    view.id = records[kind][view.index].id;
    if (categoryChanged) view.expanded.add(kind);
    view.limits[kind] = Math.max(view.limits[kind] || profileConnectedPageSize, view.index + 1);
    return view;
}

function renderProfileConnectedCube(person, records)
{
    return `<section class="profile-connected-cube profile-connected-card" data-profile-connected-explorer>
        <h3 class="profile-connected-head"><span class="profile-connected-title"><span class="profile-connected-icon">${icon.link}</span>${escapeHtml(peopleText('profile.connectedRecords'))}</span></h3>
        <div data-profile-connected-content>${renderProfileConnectedContent(person, records)}</div>
    </section>`;
}

function renderProfileConnectedContent(person, records = profileConnectedRecords(person))
{
    const view = profileConnectedSelection(person, records);
    const categoryKeyMap = {
        photos: 'profile.photos',
        archive: 'profile.archive',
        notes: 'profile.notes',
        places: 'profile.places',
        sources: 'common.sources'
    };
    const addActionKeyMap = {
        'Add photos': 'relationships.addPhotos',
        'Add files': 'profile.addFiles',
        'Add note': 'relationships.addNote',
        'Add sources': 'profile.addSources'
    };
    if (!view.kind)
    {
        return `<div class="profile-connected-empty">
            <p>${escapeHtml(peopleText('profile.noConnectedRecords'))}</p>
            <div>${profileConnectedCategories.slice(0, 3).map(([, , , label, action]) =>
                `<button class="button secondary" type="button" data-profile-resource-action="${action}">${icon.plus}${escapeHtml(peopleText(addActionKeyMap[label] || '', { defaultValue: label }))}</button>`).join('')}</div>
        </div>`;
    }
    const selected = records[view.kind][view.index];
    return `<div class="profile-connected-layout">
        <div class="profile-connected-browser">${profileConnectedCategories.filter(([key]) => records[key].length).map(([key, label, glyph, addLabel, action]) =>
        {
            const expanded = view.expanded.has(key);
            const limit = view.limits[key] || profileConnectedPageSize;
            return `<section class="profile-connected-category">
                <div class="profile-connected-category-head">
                    <button type="button" class="panel-action" data-profile-category="${key}" aria-expanded="${expanded}" aria-controls="profile-connected-${key}">
                        ${icon.chevron}${escapeHtml(peopleText(categoryKeyMap[key] || '', { defaultValue: label }))}<span>${records[key].length}</span>
                    </button>
                    ${expanded && action ? `<button type="button" class="panel-action" data-profile-resource-action="${action}" aria-label="${escapeHtml(peopleText(addActionKeyMap[addLabel] || '', { defaultValue: addLabel }))}">${renderPanelButtonLabel(icon.plus, peopleText('common.add'))}</button>` : ''}
                </div>
                <div id="profile-connected-${key}" ${expanded ? '' : 'hidden'}>
                <div class="profile-connected-records${key === 'photos' ? ' is-photo-grid' : ''}">
                ${expanded ? records[key].slice(0, limit).map(item =>
                    `<button type="button" class="profile-connected-record" data-profile-record-kind="${key}" data-profile-record-id="${escapeHtml(item.id)}"
                        aria-pressed="${view.kind === key && view.id === item.id}" title="${escapeHtml(item.title)}">
                        <span class="profile-connected-record-icon">${key === 'photos' ? renderPhotoThumbnail(item.record) : renderProfileConnectedIcon(key, item.record, glyph)}</span>
                        <span class="profile-connected-record-copy"><strong data-user-content>${escapeHtml(item.title)}</strong>${key !== 'photos' && item.meta ? `<small>${escapeHtml(item.meta)}</small>` : ''}</span>
                    </button>`).join('') : ''}
                </div>
                ${expanded && limit < records[key].length ? `<button class="panel-action" type="button" data-profile-more-records="${key}">${escapeHtml(peopleText('common.showMore'))}</button>` : ''}
                </div>
            </section>`;
        }).join('')}</div>
        <section class="profile-connected-preview" aria-label="${escapeHtml(peopleText('profile.preview'))}">
            <div class="profile-connected-preview-head">
                <h4 data-user-content title="${escapeHtml(selected.title)}">${escapeHtml(selected.title)}</h4>
                <div class="profile-connected-preview-actions">
                    ${view.kind !== 'places' ? `<button type="button" class="control-icon-button" data-profile-view-record aria-label="${escapeHtml(peopleText('profile.openFullView'))}" title="${escapeHtml(peopleText('profile.openFullView'))}">${icon.expand}</button>` : ''}
                    <button type="button" class="control-icon-button" data-profile-edit-record aria-label="${escapeHtml(peopleText('common.edit'))}" title="${escapeHtml(peopleText('common.edit'))}">${icon.edit}</button>
                    ${view.kind === 'places' ? `<button type="button" class="panel-action" data-profile-view-place>${renderPanelButtonLabel(icon.mapPin, peopleText('profile.showOnMap'))}</button>` : ''}
                    ${view.kind !== 'places' ? `<button type="button" class="control-icon-button" data-profile-unlink-record aria-label="${escapeHtml(peopleText('profile.unlinkFromPerson'))}" title="${escapeHtml(peopleText('profile.unlinkFromPerson'))}">${icon.unlink}</button>` : ''}
                </div>
            </div>
            <div class="profile-connected-preview-body">
                ${renderProfileConnectedRecord(view.kind, selected)}
            </div>
        </section>
    </div>`;
}

function openProfileConnectedRecordEditor(person, kind, recordId)
{
    const item = profileConnectedRecords(person)[kind]?.find(record => record.id === recordId);
    if (!item?.record || item.record.projectId !== person.projectId)
    {
        showToast(peopleText('profile.connectedRecordUnavailable'));
        return;
    }

    if (kind === 'photos')
    {
        openAlbumsForPhoto(recordId);
        if (state.activeModule === 'Albums' && state.selectedPhotoId === recordId)
            openAlbumsPhotoEditModal({ focus: 'date' });
        return;
    }

    if (kind === 'archive')
    {
        openFamilyArchiveItem(recordId);
        if (state.activeModule === 'Archive' && state.archiveSelectedFileId === recordId)
            openArchiveFileEditModal(recordId, { focus: 'date' });
        return;
    }

    if (kind === 'notes')
    {
        openCentralNoteFromContext(recordId, { type: 'person', id: person.id });
        return;
    }

    if (kind === 'sources')
    {
        openConnectedSource(recordId, person.projectId);
        if (state.activeModule === 'Archive' && state.archiveSelectedSourceId === recordId)
            openArchiveSourceModal(recordId);
        return;
    }

    if (kind === 'places')
    {
        state.activeModule = 'Places';
        state.placesView = 'all';
        state.selectedPlaceId = recordId;
        state.placesInspectorCollapsed = false;
        render();
        openPlaceModal(recordId);
    }
}

function renderProfileConnectedIcon(kind, record, glyph)
{
    if (kind === 'archive') return archiveFileIcon(record);
    if (kind === 'notes') return renderRelatedNoteIcon();
    if (kind === 'places') return `<span class="notes-place-icon" aria-hidden="true">${icon[glyph]}</span>`;
    return `<span class="connected-source-icon-record" aria-hidden="true">${icon[glyph]}</span>`;
}

function renderProfileConnectedRecord(kind, item, full = false)
{
    const record = item.record;
    const paragraph = (text, userContent = false) => text ? `<p${userContent ? ' data-user-content' : ''}>${escapeHtml(text)}</p>` : '';
    const meta = paragraph(item.meta);
    if (kind === 'photos')
    {
        const caption = photoDisplayField(record, 'caption');
        return `${renderPhotoThumbnail(record, { className: 'profile-connected-media', label: item.title })}
            <div class="profile-connected-media-details">
                ${caption || item.date || item.albumNames.length ? `
                <dl class="archive-file-read-list archive-source-read-list profile-connected-photo-details">
                    ${caption ? `<div class="archive-file-read-row"><dt>${escapeHtml(peopleText('common.description'))}</dt><dd data-user-content>${escapeHtml(caption)}</dd></div>` : ''}
                    ${item.date ? `<div class="archive-file-read-row"><dt>${escapeHtml(peopleText('common.date'))}</dt><dd>${escapeHtml(item.date)}</dd></div>` : ''}
                    ${item.albumNames.length ? `<div class="archive-file-read-row"><dt>${escapeHtml(peopleText('profile.albums'))}</dt><dd>${item.albumNames.map(name => `<span class="profile-connected-album" data-user-content>${escapeHtml(name)}</span>`).join('')}</dd></div>` : ''}
                </dl>` : ''}
            </div>`;
    }
    if (kind === 'archive')
    {
        const image = archiveImageExtensions.has(archiveDocumentExtension(record.name)) && archiveImageSource(record);
        const typeLabel = typeof archiveFileTypeLabel === 'function' ? archiveFileTypeLabel(record) : '';
        const details = `<div class="profile-connected-media-details">
            <p class="profile-connected-file-meta">${escapeHtml([record.size, typeLabel].filter(Boolean).join(' · '))}</p>
            ${paragraph(archiveFileDisplayField(record, 'description'), true)}
        </div>`;
        if (archiveCanViewFile(record) && !image)
        {
            return `<div data-document-tools hidden></div>
                <div class="archive-document-body" data-document-body>${paragraph(peopleText('common.loadingDocument'))}</div>
                ${details}`;
        }
        const badge = renderProfileArchiveBadge(record);
        const media = image
            ? `<div class="profile-connected-file-media">${renderPhotoThumbnail({ src: image }, { className: 'profile-connected-media', label: item.title })}${badge}</div>`
            : badge;
        return `${media}
            ${details}${!image ? paragraph(peopleText('profile.noInAppViewer')) : ''}`;
    }
    if (kind === 'notes')
    {
        const body = localizedNoteBodyText(record.body, record.projectId, record)
            || (localizedNoteBodyDelta(record.bodyDelta, record.projectId, record)?.ops || []).map(op => typeof op.insert === 'string' ? op.insert : '').join('');
        return `<div class="profile-connected-note" data-profile-note-content data-user-content>${escapeHtml(body || peopleText('profile.noNoteContent'))}</div>${meta}`;
    }
    if (kind === 'places')
    {
        const point = placeLatLng(record);
        const details = [placeSecondaryName(placeDisplayRecord(record)), placeCountry(record)].filter(Boolean);
        const canLoadMap = point && placesMapAdapter.supportedProtocol();
        return `<div class="profile-connected-map-preview">
            <div class="profile-connected-map-fallback" data-profile-map-status>${icon.mapPin}
                <span>${escapeHtml(canLoadMap ? peopleText('profile.loadingMap') : point ? peopleText('profile.mapPreviewUnavailable') : peopleText('profile.noCoordinates'))}</span>
            </div>
            ${canLoadMap ? '<div class="profile-connected-map" data-profile-place-map></div>' : ''}
        </div>
        <div class="profile-connected-media-details">
            ${paragraph(point?.join(', '))}
            ${paragraph([...new Set(details)].join(' · '), true)}
            ${paragraph(record.description || record.notes, true)}
            ${full && item.events.length ? `<ul>${item.events.map(event => `<li>${escapeHtml([profileConnectedPlaceEventLabel(event, item.personId), formatGenealogyDateLabel(event.date)].filter(Boolean).join(' · '))}</li>`).join('')}</ul>` : ''}
        </div>`;
    }
    const references = [
        ...archiveFilesForSource(record.id).map(file => archiveFileDisplayField(file, 'name')),
        ...sourceLinksForSource(record.id, null, record.projectId).map(link =>
        {
            const target = sourceTargetRecord(link.targetType, link.targetId, record.projectId);
            return target?.names ? peopleDisplayPersonName(target) : (target?.title || target?.name);
        }).filter(Boolean)
    ];
    return `${renderArchiveSourceDetails(record, localizedSourceCategoryLabel(record.category), { allowPlaceNavigation: false })}
        ${full && references.length ? `<h4>${escapeHtml(peopleText('profile.references'))}</h4><ul>${[...new Set(references)].map(reference => `<li data-user-content>${escapeHtml(reference)}</li>`).join('')}</ul>` : ''}`;
}

function renderProfileArchiveBadge(file)
{
    return `<div class="profile-connected-file-placeholder">${archiveFileIcon(file)}</div>`;
}

async function mountProfileConnectedMap(host, place)
{
    if (!host) return;
    const point = placeLatLng(place);
    if (!point) return;
    let map;
    let timer;
    let observer;
    const status = host.previousElementSibling;
    const cleanup = () =>
    {
        clearTimeout(timer);
        observer?.disconnect();
        map?.remove();
    };
    const showFallback = () =>
    {
        cleanup();
        host.hidden = true;
        if (status) status.querySelector('span').textContent = peopleText('profile.mapPreviewUnavailable');
    };
    try
    {
        const library = await placesMapAdapter.load();
        if (!host.isConnected) return;
        map = placesMapAdapter.createMap(host, document.documentElement.dataset.theme);
        map.jumpTo({ center: placesMapAdapter.toLngLat(point), zoom: 12 });
        new library.Marker().setLngLat(placesMapAdapter.toLngLat(point)).addTo(map);
        observer = new MutationObserver(() =>
        {
            if (!host.isConnected) cleanup();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        timer = setTimeout(showFallback, PLACES_MAP_CONFIG.loadTimeoutMs);
        map.once('load', () =>
        {
            clearTimeout(timer);
            host.classList.add('is-ready');
            if (status) status.hidden = true;
        });
    }
    catch (_error)
    {
        showFallback();
    }
}

function mountProfileConnectedPreview(explorer)
{
    const layout = explorer.querySelector('.profile-connected-layout');
    const preview = explorer.querySelector('.profile-connected-preview');
    if (layout && preview)
    {
        const selectedRow = layout.querySelector('[data-profile-record-id][aria-pressed="true"]');
        if (selectedRow && getComputedStyle(layout).gridTemplateColumns.split(' ').length === 1)
        {
            if (selectedRow.nextElementSibling !== preview) selectedRow.after(preview);
        }
        else if (preview.parentElement !== layout) layout.append(preview);
    }
    if (!preview || preview.dataset.mounted) return;
    preview.dataset.mounted = 'true';
    const { kind, id, personId } = profileConnectedView;
    const person = getPerson(personId);
    const item = person && profileConnectedRecords(person)[kind]?.find(record => record.id === id);
    if (item) mountProfileConnectedContent(preview, kind, item, true);
}

function mountProfileConnectedContent(host, kind, item, preview = false)
{
    if (host.querySelector('[data-document-body]'))
        renderArchiveDocumentContent(item.record, host, {
            preview,
            onError: body => body.insertAdjacentHTML('afterbegin', renderProfileArchiveBadge(item.record))
        });
    const noteHost = host.querySelector('[data-profile-note-content]');
    if (noteHost && window.Quill && item.record.bodyDelta)
    {
        const note = document.createElement('div');
        try
        {
            const quill = new window.Quill(note, { readOnly: true, modules: { toolbar: false } });
            quill.setContents(localizedNoteBodyDelta(cloneRichTextDelta(item.record.bodyDelta), item.record.projectId, item.record), 'silent');
            noteHost.replaceChildren(note);
        }
        catch (_error) { /* Plain text remains available. */ }
    }
    if (kind === 'places') mountProfileConnectedMap(host.querySelector('[data-profile-place-map]'), item.record);
}

function openProfileConnectedViewer(person, explorer)
{
    const view = profileConnectedView;
    const category = view.kind;
    const records = profileConnectedRecords(person)[category];
    if (!records?.length) return;
    const scrollTop = main.scrollTop;
    openModal(`<div class="modal profile-connected-viewer" role="dialog" aria-modal="true" aria-labelledby="profile-connected-viewer-title">
        <div class="modal-header"><h2 id="profile-connected-viewer-title" data-user-content></h2>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body" data-profile-viewer-body></div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-profile-viewer-step="-1">${escapeHtml(peopleText('profile.previousRecord'))}</button>
            <span data-profile-viewer-count role="status"></span>
            <button class="button secondary" type="button" data-profile-viewer-step="1">${escapeHtml(peopleText('profile.nextRecord'))}</button>
        </div>
    </div>`);
    const modal = modalBackdrop.querySelector('.profile-connected-viewer');
    modal.dataset.recordNavigation = '';
    const body = modal.querySelector('[data-profile-viewer-body]');
    const previous = modal.querySelector('[data-profile-viewer-step="-1"]');
    const next = modal.querySelector('[data-profile-viewer-step="1"]');
    let index = view.index;
    const show = () =>
    {
        const item = records[index];
        modal.querySelector('h2').textContent = item.title;
        const content = document.createElement('div');
        content.innerHTML = renderProfileConnectedRecord(category, item, true);
        body.replaceChildren(content);
        body.scrollTop = 0;
        // Records cycle in both directions (#657); a single record has nowhere to go.
        previous.disabled = next.disabled = records.length < 2;
        modal.querySelector('[data-profile-viewer-count]').textContent =
            peopleText('common.ofTotal', { current: index + 1, total: records.length });
        mountProfileConnectedContent(content, category, item);
    };
    const step = delta =>
    {
        if (records.length < 2) return;
        index = (index + delta + records.length) % records.length;
        show();
    };
    [previous, next].forEach(button => button.addEventListener('click', () => step(Number(button.dataset.profileViewerStep))));
    // Left/Right step records like the buttons. Keys owned by an embedded document viewer
    // (#720), editable fields, modified shortcuts, menus and other dialogs are left alone.
    const onKeyDown = event =>
    {
        if (!modal.isConnected)
        {
            // Parked under a nested dialog: wait. Replaced outright: stop listening.
            if (!nestedModalFrames.some(frame => frame.content.contains(modal))) document.removeEventListener('keydown', onKeyDown);
            return;
        }
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey
            || event.metaKey || event.shiftKey || event.isComposing) return;
        const target = event.target instanceof Element ? event.target : null;
        if (target && !(target === document.body || modal.contains(target))) return;
        if (target?.closest('input, textarea, select, [contenteditable="true"], [data-document-keyboard]')
            || document.querySelector('.menu-popover, .common-menu, .dropdown-menu')) return;
        event.preventDefault();
        step(event.key === 'ArrowRight' ? 1 : -1);
    };
    document.addEventListener('keydown', onKeyDown);
    modalBackdrop.afterClose = () =>
    {
        document.removeEventListener('keydown', onKeyDown);
        if (!explorer.isConnected) return;
        view.index = index;
        view.id = records[index].id;
        view.expanded.add(category);
        explorer.querySelector('[data-profile-connected-content]').innerHTML = renderProfileConnectedContent(person);
        mountProfileConnectedPreview(explorer);
        explorer.querySelector('[data-profile-view-record]')?.focus({ preventScroll: true });
        main.scrollTop = scrollTop;
    };
    show();
}

function bindProfileConnectedExplorer(person)
{
    person = getPerson(person.id);
    const explorer = main.querySelector('[data-profile-connected-explorer]');
    if (!explorer || !person) return;
    profileConnectedResizeObserver?.disconnect();
    const observer = new ResizeObserver(() =>
    {
        if (explorer.isConnected) mountProfileConnectedPreview(explorer);
        else observer.disconnect();
    });
    profileConnectedResizeObserver = observer;
    observer.observe(explorer);
    mountProfileConnectedPreview(explorer);
    explorer.addEventListener('click', event =>
    {
        const button = event.target.closest('button');
        if (!button) return;
        const view = profileConnectedView;
        const { profileCategory, profileRecordKind, profileRecordId, profileMoreRecords, profileResourceAction } = button.dataset;
        if (button.hasAttribute('data-profile-view-place'))
        {
            state.placesView = 'all';
            showPlaceOnMap(view.id);
            return;
        }
        if (button.hasAttribute('data-profile-view-record'))
        {
            openProfileConnectedViewer(person, explorer);
            return;
        }
        if (button.hasAttribute('data-profile-edit-record'))
        {
            openProfileConnectedRecordEditor(person, view.kind, view.id);
            return;
        }
        if (button.hasAttribute('data-profile-unlink-record'))
        {
            const context = { contextType: 'person', contextId: person.id, onUnlinked: renderAfterPersonConnectedResourcesChanged };
            if (view.kind === 'photos') removePhotoPersonTag(view.id, person.id);
            if (view.kind === 'archive') openConnectedFileUnlinkConfirm({ ...context, fileId: view.id });
            if (view.kind === 'notes') openConnectedNoteUnlinkConfirm({ ...context, noteId: view.id });
            if (view.kind === 'sources') openConnectedSourceUnlinkConfirm({
                sourceId: view.id, targetType: 'person', targetId: person.id,
                projectId: person.projectId, onUnlinked: renderAfterPersonConnectedResourcesChanged
            });
            return;
        }
        if (profileResourceAction)
        {
            if (profileResourceAction === 'add-photos') openAddPhotosToPersonModal(person.id);
            if (profileResourceAction === 'add-files') openPersonFilesModal(person.id);
            if (profileResourceAction === 'add-note') openPersonNotesModal(person.id, 'profile');
            if (profileResourceAction === 'add-sources') openSourcesForTargetModal({
                targetType: 'person', targetId: person.id, projectId: person.projectId,
                title: peopleText('profile.addSources'), subtitle: peopleDisplayPersonName(person) || person.name,
                afterSave: renderAfterPersonConnectedResourcesChanged
            });
            return;
        }
        let focus;
        if (profileCategory)
        {
            if (view.expanded.has(profileCategory)) view.expanded.delete(profileCategory);
            else view.expanded.add(profileCategory);
            focus = `[data-profile-category="${profileCategory}"]`;
        }
        else if (profileMoreRecords)
        {
            const oldLimit = view.limits[profileMoreRecords] || profileConnectedPageSize;
            view.limits[profileMoreRecords] = oldLimit + profileConnectedPageSize;
            focus = `#profile-connected-${profileMoreRecords} .profile-connected-record:nth-of-type(${oldLimit + 1})`;
        }
        else if (profileRecordKind)
        {
            view.kind = profileRecordKind;
            view.id = profileRecordId;
            focus = '[data-profile-record-id][aria-pressed="true"]';
        }
        else return;
        explorer.querySelector('[data-profile-connected-content]').innerHTML = renderProfileConnectedContent(person);
        mountProfileConnectedPreview(explorer);
        explorer.querySelector(focus)?.focus({ preventScroll: true });
    });
}

function renderProfileCompactTimeline(person, events)
{
    const timelineContent =
        renderFamilyTreeTimeline(person.id, events);

    return `
        <section
          class="profile-compact-timeline profile-connected-card"
          aria-label="${escapeHtml(peopleText('profile.timeline'))}">

          <h3 class="profile-connected-head profile-timeline-head">
            <span class="profile-connected-title">
              <span class="profile-connected-icon">
                ${icon.clock}
              </span>

              <span>${escapeHtml(peopleText('profile.timeline'))}</span>
            </span>

            <button class="panel-action profile-connected-action" type="button" data-profile-timeline-add-fact aria-haspopup="dialog">
              ${icon.plus}<span>${escapeHtml(peopleText('profile.addFact'))}</span>
            </button>
          </h3>

          <div class="profile-compact-timeline-list">
            ${timelineContent}
          </div>
        </section>
      `;
}

function renderProfileFamilyHub(person, familyIndex)
{
    return `
        <section
          class="profile-side-card profile-family-hub"
          aria-label="${escapeHtml(peopleText('profile.familyRelationships'))}">

          <h3 class="profile-family-head">
            <span class="section-title profile-family-title">
              <span
                class="profile-family-title-icon"
                aria-hidden="true">
                ${icon.peoplegroup}
              </span>

              <span>${escapeHtml(peopleText('common.family'))}</span>
            </span>

            <button class="panel-action profile-connected-action" type="button" data-profile-add-relative aria-haspopup="dialog" aria-expanded="false">
              ${icon.plus}<span>${escapeHtml(peopleText('profile.addRelative'))}</span>
            </button>
          </h3>

          <div class="profile-family-scroll">
            ${renderRelationships(person.id, getRelationshipGroups(person.id, familyIndex))}
          </div>
        </section>
      `;
}

function activateProfileCardSection(
    card,
    sectionId,
    {
        focusTab = false
    } = {}
)
{
    if (!card) return;

    const activeSection =
        normalizeProfileCardSection(sectionId);

    state.peopleProfileEditTab =
        activeSection;

    const tabs = [
        ...card.querySelectorAll(
            '[data-profile-card-tab]'
        )
    ];

    const panels = [
        ...card.querySelectorAll(
            '[data-profile-card-panel]'
        )
    ];

    tabs.forEach(tab =>
    {
        const isActive =
            tab.dataset.profileCardTab
          === activeSection;

        tab.classList.toggle(
            'active',
            isActive
        );

        tab.setAttribute(
            'aria-selected',
            isActive ? 'true' : 'false'
        );

        tab.tabIndex = isActive ? 0 : -1;
    });

    panels.forEach(panel =>
    {
        const isActive =
            panel.dataset.profileCardPanel
          === activeSection;

        panel.classList.toggle(
            'active',
            isActive
        );

        panel.setAttribute(
            'aria-hidden',
            isActive ? 'false' : 'true'
        );

        if (isActive)
        {
            panel.removeAttribute('inert');
        }
        else
        {
            panel.setAttribute('inert', '');
        }
    });

    if (focusTab)
    {
        card.querySelector(
            `[data-profile-card-tab="${
                CSS.escape(activeSection)
            }"]`
        )?.focus();
    }
}

function bindProfileCardTabs(card)
{
    if (!card) return;

    const tabs = [
        ...card.querySelectorAll(
            '[data-profile-card-tab]'
        )
    ];

    tabs.forEach((tab, index) =>
    {
        tab.addEventListener('click', () =>
        {
            activateProfileCardSection(
                card,
                tab.dataset.profileCardTab
            );
        });

        tab.addEventListener(
            'keydown',
            event =>
            {
                const handledKeys = [
                    'ArrowLeft',
                    'ArrowRight',
                    'Home',
                    'End'
                ];

                if (
                    !handledKeys.includes(event.key)
                )
                {
                    return;
                }

                event.preventDefault();

                let nextIndex = index;

                if (event.key === 'ArrowLeft')
                {
                    nextIndex =
                        (index - 1 + tabs.length)
                % tabs.length;
                }

                if (event.key === 'ArrowRight')
                {
                    nextIndex =
                        (index + 1)
                % tabs.length;
                }

                if (event.key === 'Home')
                {
                    nextIndex = 0;
                }

                if (event.key === 'End')
                {
                    nextIndex = tabs.length - 1;
                }

                activateProfileCardSection(
                    card,
                    tabs[nextIndex]
                        .dataset.profileCardTab,
                    {
                        focusTab: true
                    }
                );
            }
        );
    });
}

function bindPeopleProfileControls(person)
{
    bindRepeatableFacts(main);
    bindToasts(main);

    bindRelationshipList(main, 'profile');
    bindProfileConnectedExplorer(person);
    bindConnectedNoteLinks(
        main
    );
    bindConnectedFileLinks(
        main,
        {
            onUnlinked:
            ({
                contextType
            }) =>
            {
                if (
                    contextType
                !== 'person'
                )
                {
                    return;
                }

                renderAfterPersonConnectedResourcesChanged();
            }
        }
    );
    bindTimelineSourceControls(
        main,
        {
            afterSave:
            renderAfterPersonConnectedResourcesChanged
        }
    );
    bindConnectedSourceLinks(
        main,
        {
            onUnlinked:
            ({
                targetType
            }) =>
            {
                if (
                    targetType
                  === 'person'
                )
                {
                    renderAfterPersonConnectedResourcesChanged();
                }
            }
        }
    );
    const profileCard = main.querySelector(
        '[data-profile-card-root]'
    );
    bindProfileCardTabs(profileCard);
    profileCard?.addEventListener('click', event =>
    {
        const add = event.target.closest('[data-profile-new-fact]');
        if (add)
        {
            openTimelinePersonEditor({ kind: 'newAttribute', personId: person.id, tag: add.dataset.profileNewFact });
            return;
        }

        const step = event.target.closest('[data-profile-fact-step]');
        if (!step || step.disabled) return;
        const panel = step.closest('[data-profile-card-panel]');
        const tag = step.closest('[data-profile-fact-tag]').dataset.profileFactTag;
        const direction = step.dataset.profileFactStep;
        const hadFocus = document.activeElement === step;
        panel.innerHTML = renderRepeatableFactReadOnly(person, tag, step.dataset.profileFactId);
        if (hadFocus)
        {
            const nextFocus = panel.querySelector(`[data-profile-fact-step="${direction}"]:enabled`)
                || panel.querySelector('[data-profile-fact-step]:enabled');
            nextFocus?.focus({ preventScroll: true });
        }
    });
    main.querySelector('#profileEditButton')?.addEventListener('click', () =>
    {
        const currentPerson = getPerson(person.id);
        if (currentPerson && !currentPerson.deleted && currentPerson.projectId === currentProjectId())
            openEditPersonModal(currentPerson.id);
    });
    main
        .querySelector('#profileMoreActions')
        ?.addEventListener(
            'click',
            event =>
            {
                openPeopleActionsMenu(
                    person.id,
                    event.currentTarget,
                    {
                        includeProfile: false, includeDefaultPerson: true
                    }
                );
            }
        );
    profileCard?.querySelector('[data-profile-add-fact]')?.addEventListener('click', () =>
    {
        const tab = normalizeProfileCardSection(state.peopleProfileEditTab);
        const tag = { education: 'EDUC', work: 'OCCU', other: 'FACT' }[tab];
        const target = tag ? { kind: 'newAttribute', tag } : { kind: 'additionalFacts' };
        openTimelinePersonEditor({ ...target, personId: person.id });
    });
    main.querySelector('[data-profile-add-relative]')?.addEventListener('click', event =>
        openRelativePopover(event.currentTarget, person.id));
    // Timeline's own Add fact always opens the general Additional facts editor (#613).
    main.querySelector('[data-profile-timeline-add-fact]')?.addEventListener('click', () => openAddFactOverlay(person));
}

function openProfileFamilyMember(
    personId
)
{
    if (!personId)
    {
        showToast(
            peopleText('profile.placeholderFamilyMember')
        );

        return;
    }

    if (!getPerson(personId))
    {
        showToast(
            peopleText('profile.familyMemberNotLinked')
        );

        return;
    }

    state.selectedPeopleId =
        personId;

    state.selectedPersonId =
        personId;

    state.peopleView =
        'profile';

    state.peopleSide =
        'profile';

    renderPeople();
}

