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

              <div class="profile-hero-copy" data-i18n-migrated>
                <h1 data-user-content>
                  ${renderProfileHeroName(person, centralPerson)}
                </h1>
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
                  data-i18n-migrated>
                  ${escapeHtml(peopleText('profile.photosCount', `${connected.photos.length} ${connected.photos.length === 1 ? 'photo' : 'photos'}`, { count: connected.photos.length }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--files
                  "
                  data-i18n-migrated>
                  ${escapeHtml(peopleText('profile.filesCount', `${connected.archive.length} ${connected.archive.length === 1 ? 'file' : 'files'}`, { count: connected.archive.length }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--notes
                  "
                  data-i18n-migrated>
                  ${escapeHtml(peopleText('profile.notesCount', `${connected.notes.length} ${connected.notes.length === 1 ? 'note' : 'notes'}`, { count: connected.notes.length }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--places
                  "
                  data-i18n-migrated>
                  ${escapeHtml(peopleText('profile.placesCount', `${placeCount} ${placeCount === 1 ? 'place' : 'places'}`, { count: placeCount }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--events
                  "
                  data-i18n-migrated>
                  ${escapeHtml(peopleText('profile.eventsCount', `${eventCount} ${eventCount === 1 ? 'event' : 'events'}`, { count: eventCount }))}
                </span>

                <span
                  class="
                    app-chip
                    app-chip--sources
                  "
                  data-i18n-migrated>
                  ${escapeHtml(peopleText('profile.sourcesCount', `${sourceCount} ${sourceCount === 1 ? 'source' : 'sources'}`, { count: sourceCount }))}
                </span>
              </div>
            </div>

            <div class="profile-hero-actions" data-i18n-migrated>
              <button class="button primary" type="button" id="profileEditButton">
                ${icon.edit}
                ${escapeHtml(peopleText('profile.editProfile', 'Edit profile'))}
              </button>

              <button
                class="button secondary control-icon-button profile-hero-more-actions"
                type="button"
                id="profileMoreActions"
                aria-label="${escapeHtml(peopleText('profile.moreActions', 'More actions'))}"
                title="${escapeHtml(peopleText('profile.moreActions', 'More actions'))}"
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
            ${renderProfileCompactTimeline(person, events.sort(compareTimelineEvents))}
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
        ? peopleText('common.living', 'Living')
        : safeStatus === 'Deceased'
            ? peopleText('common.deceased', 'Deceased')
            : peopleText('common.unknown', 'Unknown');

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
        <article class="profile-card profile-full-card" data-profile-card-root data-i18n-migrated>
          <h3>
            <span class="section-title">${icon.people} ${escapeHtml(peopleText('directory.profile', 'Profile'))}</span>
            <button class="panel-action profile-connected-action" type="button" data-profile-add-fact>
              ${icon.plus}<span>${escapeHtml(peopleText('profile.addFact', 'Add fact'))}</span>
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
            ? peopleText(`facts.religions.${religion.toLowerCase()}`, religion)
            : religion;
    const additionalRows = [
        [peopleText('facts.alternativeNames', 'Alternative names'), details.alternativeNames, { fullValue: true, userContent: true }],
        [peopleText('facts.religion', 'Religion'), religionDisplay, isStandardReligion ? {} : { fullValue: true, userContent: true }],
        [peopleText('profile.baptismDate', 'Baptism date'), profileDetailDateLabel(details.baptismDate, '')],
        [peopleText('facts.baptismPlace', 'Baptism place'), baptismPlaceDisplay, { fullValue: true, userContent: true }]
    ].filter(([, value]) => value);

    const firstDisplay = peopleDisplayPersonSegment(centralPerson, 'first', name.first) || '-';
    const lastDisplay = peopleDisplayPersonSegment(centralPerson, 'last', name.surname) || '-';
    const patronymDisplay = peopleDisplayPersonSegment(centralPerson, 'middle', name.patronym) || '-';
    const maidenDisplay = peopleDisplayPersonSegment(centralPerson, 'maiden', details.maidenName) || '-';
    const prefixDisplay = peopleDisplayPersonSegment(centralPerson, 'prefix', details.prefix) || '-';
    const suffixDisplay = peopleDisplayPersonSegment(centralPerson, 'suffix', details.suffix) || '-';
    const genderLabel = isFemale
        ? peopleText('common.female', 'Female')
        : person.gender === 'male'
            ? peopleText('common.male', 'Male')
            : peopleText('common.unknown', 'Unknown');

    return `
        <div
          class="
            profile-readonly-grid
            profile-readonly-grid-tabbed
            main
          ">

          <section class="profile-info-block">
            <h4>${escapeHtml(peopleText('profile.identity', 'Identity'))}</h4>
            ${renderProfileInfoRow(
                peopleText('common.gender', 'Gender'),
                genderLabel
            )}
            ${renderProfileInfoRow(
                peopleText('editor.firstName', 'First name'),
                firstDisplay, { fullValue: true, userContent: true }
            )}

            ${renderProfileInfoRow(
                peopleText('editor.lastName', 'Last name'),
                lastDisplay, { fullValue: true, userContent: true }
            )}

            ${renderProfileInfoRow(
                peopleText('profile.patronym', 'Patronym'),
                patronymDisplay, { fullValue: true, userContent: true }
            )}

            ${isFemale
                ? renderProfileInfoRow(
                    peopleText('editor.maidenName', 'Maiden name'),
                    maidenDisplay, { fullValue: true, userContent: true }
                )
                : ''}

            ${renderProfileInfoRow(
                peopleText('facts.prefix', 'Prefix'),
                prefixDisplay, { fullValue: true, userContent: true }
            )}

            ${renderProfileInfoRow(
                peopleText('facts.suffix', 'Suffix'),
                suffixDisplay, { fullValue: true, userContent: true }
            )}
          </section>

          <section class="profile-info-block">
            <h4>${escapeHtml(peopleText('profile.vitalRecords', 'Vital records'))}</h4>

            ${renderProfileInfoRowRaw(
                peopleText('profile.livingStatus', 'Living status'),
                renderProfileStatusValue(
                    person.living || 'Unknown'
                )
            )}
            
            ${renderProfileInfoRow(
                peopleText('profile.birthDate', 'Birth date'),
                birthLabel || '-'
            )}

            ${renderProfileInfoRow(
                peopleText('common.birthPlace', 'Birth place'),
                birthPlaceDisplay || '-', { fullValue: true, userContent: true }
            )}

            ${isDeceased
                ? `
                ${renderProfileInfoRow(
                    peopleText('profile.deathDate', 'Death date'),
                    deathLabel || '-'
                )}

                ${renderProfileInfoRow(
                    peopleText('common.deathPlace', 'Death place'),
                    deathPlaceDisplay || '-', { fullValue: true, userContent: true }
                )}

                ${renderProfileInfoRow(
                    peopleText('profile.deathReason', 'Death reason'),
                    details.deathReason || '-', { fullValue: true, userContent: true }
                )}

                ${renderProfileInfoRow(
                    peopleText('facts.burialPlace', 'Burial place'),
                    burialPlaceDisplay || '-', { fullValue: true, userContent: true }
                )}
              `
                : ''}
          </section>

          <section class="profile-info-block">
            <h4>${escapeHtml(peopleText('profile.additionalInformation', 'Additional information'))}</h4>
            ${additionalRows.length
                ? additionalRows.map(([label, value, options]) => renderProfileInfoRow(label, value, options)).join('')
                : `<p class="panel-muted">${escapeHtml(peopleText('profile.notRecorded', 'Not recorded'))}</p>`}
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
          aria-label="${escapeHtml(peopleText('profile.cardSectionsLabel', 'Profile card sections'))}">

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
                ${escapeHtml(peopleText(`profile.${sectionKeyMap[section.id] || 'mainInformation'}`, section.label))}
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

function profileConnectedPlaceEventLabel(
    event
)
{
    return (
        cleanEditFieldValue(
            event?.title
        )
        || cleanEditFieldValue(
            event?.type
        )
        || peopleText('profile.event', 'Event')
    );
}

function profileConnectedPlaceMeta(
    events
)
{
    const labels = [
        ...new Set(
            events
                .map(
                    profileConnectedPlaceEventLabel
                )
                .filter(Boolean)
        )
    ];

    const visibleLabels =
        labels.slice(0, 2);

    const remainingCount =
        labels.length
        - visibleLabels.length;

    return [
        visibleLabels.join(' · '),

        remainingCount > 0
            ? `+${remainingCount} ${peopleText('common.more', 'more')}`
            : ''
    ]
        .filter(Boolean)
        .join(' · ')
        || peopleText('profile.linkedEvent', 'Linked event');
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
            || peopleText('common.unnamedPlace', 'Unnamed place'),

            meta:
            profileConnectedPlaceMeta(
                group.events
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
    const places = eventPlaces.map(item => ({ ...item, record: getPlace(item.id) }));
    const knownPlaces = new Set(places.map(item => item.id));
    const placeFields = [person.birth, person.death, ...(person.attributes || []), ...(person.events || [])];
    for (const place of sampleData.places || [])
    {
        if (place.projectId !== person.projectId || knownPlaces.has(place.id)) continue;
        if (!placeFields.some(field => recordHasPlaceReference(field, place.id))) continue;
        places.push({
            id: place.id,
            record: place,
            title: peopleDisplayPlaceEvent('place', place, 'name', place.id, place.name || placeDisplayText(place)) || peopleText('common.unnamedPlace', 'Unnamed place'),
            meta: placeCountry(place),
            events: []
        });
    }
    return {
        photos: getPhotosForPerson(person.id).map(photo => ({
            id: photo.id, record: photo, title: photo.title || photo.filename || peopleText('profile.photo', 'Photo'),
            date: formatPhotoDate(photo),
            albumNames: albums.filter(album => (photo.albumIds || []).includes(album.id)).map(album => album.name)
        })),
        archive: getArchiveFilesForPerson(person.id).map(file => ({
            id: file.id, record: file, title: file.name, meta: connectedFileMeta(file)
        })),
        notes: getNotesForPerson(person.id).map(note => ({
            id: note.id, record: note, title: note.title, meta: formatProjectDate(note.updatedAt || note.createdAt, '')
        })),
        places,
        sources: sourcesForTarget('person', person.id, person.projectId).map(source => ({
            id: source.id, record: source, title: source.title, meta: connectedSourceDetailMeta(source)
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
    return `<section class="profile-connected-cube profile-connected-card" data-profile-connected-explorer data-i18n-migrated>
        <h3 class="profile-connected-head"><span class="profile-connected-title"><span class="profile-connected-icon">${icon.link}</span>${escapeHtml(peopleText('profile.connectedRecords', 'Connected records'))}</span></h3>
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
            <p>${escapeHtml(peopleText('profile.noConnectedRecords', 'No connected records'))}</p>
            <div>${profileConnectedCategories.slice(0, 3).map(([, , , label, action]) =>
                `<button class="button secondary" type="button" data-profile-resource-action="${action}">${icon.plus}${escapeHtml(peopleText(addActionKeyMap[label] || '', label))}</button>`).join('')}</div>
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
                        ${icon.chevron}${escapeHtml(peopleText(categoryKeyMap[key] || '', label))}<span>${records[key].length}</span>
                    </button>
                    ${expanded && action ? `<button type="button" class="panel-action" data-profile-resource-action="${action}" aria-label="${escapeHtml(peopleText(addActionKeyMap[addLabel] || '', addLabel))}">${renderPanelButtonLabel(icon.plus, peopleText('common.add', 'Add'))}</button>` : ''}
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
                ${expanded && limit < records[key].length ? `<button class="panel-action" type="button" data-profile-more-records="${key}">${escapeHtml(peopleText('common.showMore', 'Show more'))}</button>` : ''}
                </div>
            </section>`;
        }).join('')}</div>
        <section class="profile-connected-preview" aria-label="${escapeHtml(peopleText('profile.preview', 'Preview'))}">
            <div class="profile-connected-preview-head">
                <h4 data-user-content title="${escapeHtml(selected.title)}">${escapeHtml(selected.title)}</h4>
                <div class="profile-connected-preview-actions">
                    ${view.kind !== 'places' ? `<button type="button" class="control-icon-button" data-profile-view-record aria-label="${escapeHtml(peopleText('profile.openFullView', 'Open full view'))}" title="${escapeHtml(peopleText('profile.openFullView', 'Open full view'))}">${icon.expand}</button>` : ''}
                    <button type="button" class="control-icon-button" data-profile-edit-record aria-label="${escapeHtml(peopleText('common.edit', 'Edit'))}" title="${escapeHtml(peopleText('common.edit', 'Edit'))}">${icon.edit}</button>
                    ${view.kind === 'places' ? `<button type="button" class="panel-action" data-profile-view-place>${renderPanelButtonLabel(icon.mapPin, peopleText('profile.showOnMap', 'Show on map'))}</button>` : ''}
                    ${view.kind !== 'places' ? `<button type="button" class="control-icon-button" data-profile-unlink-record aria-label="${escapeHtml(peopleText('profile.unlinkFromPerson', 'Unlink from person'))}" title="${escapeHtml(peopleText('profile.unlinkFromPerson', 'Unlink from person'))}">${icon.unlink}</button>` : ''}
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
        showToast(peopleText('profile.connectedRecordUnavailable', 'The connected record is no longer available.'));
        return;
    }

    if (kind === 'photos')
    {
        openAlbumsForPhoto(recordId);
        if (state.activeModule === 'Albums' && state.selectedPhotoId === recordId)
            beginAlbumsPhotoEdit();
        return;
    }

    if (kind === 'archive')
    {
        openFamilyArchiveItem(recordId);
        if (state.activeModule === 'Archive' && state.archiveSelectedFileId === recordId)
            beginArchiveFileEdit();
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
        return `${renderPhotoThumbnail(record, { className: 'profile-connected-media', label: item.title })}
            <div class="profile-connected-media-details">
                ${record.caption || item.date || item.albumNames.length ? `
                <dl class="archive-file-read-list archive-source-read-list profile-connected-photo-details">
                    ${record.caption ? `<div class="archive-file-read-row"><dt>${escapeHtml(peopleText('common.description', 'Description'))}</dt><dd data-user-content>${escapeHtml(record.caption)}</dd></div>` : ''}
                    ${item.date ? `<div class="archive-file-read-row"><dt>${escapeHtml(peopleText('common.date', 'Date'))}</dt><dd>${escapeHtml(item.date)}</dd></div>` : ''}
                    ${item.albumNames.length ? `<div class="archive-file-read-row"><dt>${escapeHtml(peopleText('profile.albums', 'Albums'))}</dt><dd>${item.albumNames.map(name => `<span class="profile-connected-album" data-user-content>${escapeHtml(name)}</span>`).join('')}</dd></div>` : ''}
                </dl>` : ''}
            </div>`;
    }
    if (kind === 'archive')
    {
        const image = archiveImageExtensions.has(archiveDocumentExtension(record.name)) && archiveImageSource(record);
        const typeLabel = typeof archiveFileTypeLabel === 'function' ? archiveFileTypeLabel(record) : '';
        const localizedType = typeLabel && typeof t === 'function' ? t(typeLabel) : typeLabel;
        const details = `<div class="profile-connected-media-details">
            <p class="profile-connected-file-meta">${escapeHtml([record.size, localizedType].filter(Boolean).join(' · '))}</p>
            ${paragraph(record.description, true)}
        </div>`;
        if (archiveCanViewFile(record) && !image)
        {
            return `<div data-document-tools hidden></div>
                <div class="archive-document-body" data-document-body>${paragraph(peopleText('common.loadingDocument', 'Loading document…'))}</div>
                ${details}`;
        }
        const badge = renderProfileArchiveBadge(record);
        const media = image
            ? `<div class="profile-connected-file-media">${renderPhotoThumbnail({ src: image }, { className: 'profile-connected-media', label: item.title })}${badge}</div>`
            : badge;
        return `${media}
            ${details}${!image ? paragraph(peopleText('profile.noInAppViewer', 'No in-app viewer is available for this file.')) : ''}`;
    }
    if (kind === 'notes')
    {
        const body = record.body || (record.bodyDelta?.ops || []).map(op => typeof op.insert === 'string' ? op.insert : '').join('');
        return `<div class="profile-connected-note" data-profile-note-content data-user-content>${escapeHtml(body || peopleText('profile.noNoteContent', 'No note content'))}</div>${meta}`;
    }
    if (kind === 'places')
    {
        const point = placeLatLng(record);
        const details = [placeSecondaryName(record), placeCountry(record)].filter(Boolean);
        const canLoadMap = point && placesMapAdapter.supportedProtocol();
        return `<div class="profile-connected-map-preview">
            <div class="profile-connected-map-fallback" data-profile-map-status>${icon.mapPin}
                <span>${escapeHtml(canLoadMap ? peopleText('profile.loadingMap', 'Loading map…') : point ? peopleText('profile.mapPreviewUnavailable', 'Map preview unavailable') : peopleText('profile.noCoordinates', 'No coordinates'))}</span>
            </div>
            ${canLoadMap ? '<div class="profile-connected-map" data-profile-place-map></div>' : ''}
        </div>
        <div class="profile-connected-media-details">
            ${paragraph(point?.join(', '))}
            ${paragraph([...new Set(details)].join(' · '), true)}
            ${paragraph(record.description || record.notes, true)}
            ${full && item.events.length ? `<ul>${item.events.map(event => `<li>${escapeHtml([profileConnectedPlaceEventLabel(event), formatGenealogyDateLabel(event.date)].filter(Boolean).join(' · '))}</li>`).join('')}</ul>` : ''}
        </div>`;
    }
    const references = [
        ...archiveFilesForSource(record.id).map(file => file.name),
        ...sourceLinksForSource(record.id, null, record.projectId).map(link =>
        {
            const target = sourceTargetRecord(link.targetType, link.targetId, record.projectId);
            return target?.names ? peopleDisplayPersonName(target) : (target?.title || target?.name);
        }).filter(Boolean)
    ];
    return `${renderArchiveSourceDetails(record, localizedSourceCategoryLabel(record.category), { allowPlaceNavigation: false })}
        ${full && references.length ? `<h4>${escapeHtml(peopleText('profile.references', 'References'))}</h4><ul>${[...new Set(references)].map(reference => `<li data-user-content>${escapeHtml(reference)}</li>`).join('')}</ul>` : ''}`;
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
        if (status) status.querySelector('span').textContent = peopleText('profile.mapPreviewUnavailable', 'Map preview unavailable');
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
    openModal(`<div class="modal profile-connected-viewer" role="dialog" aria-modal="true" aria-labelledby="profile-connected-viewer-title" data-i18n-migrated>
        <div class="modal-header"><h2 id="profile-connected-viewer-title" data-user-content></h2>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">${icon.close}</button>
        </div>
        <div class="modal-body" data-profile-viewer-body></div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-profile-viewer-step="-1">${escapeHtml(peopleText('profile.previousRecord', 'Previous record'))}</button>
            <span data-profile-viewer-count role="status"></span>
            <button class="button secondary" type="button" data-profile-viewer-step="1">${escapeHtml(peopleText('profile.nextRecord', 'Next record'))}</button>
        </div>
    </div>`);
    const modal = modalBackdrop.querySelector('.profile-connected-viewer');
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
        previous.disabled = index === 0;
        next.disabled = index === records.length - 1;
        modal.querySelector('[data-profile-viewer-count]').textContent =
            peopleText('common.ofTotal', `${index + 1} of ${records.length}`, { current: index + 1, total: records.length });
        mountProfileConnectedContent(content, category, item);
    };
    [previous, next].forEach(button => button.addEventListener('click', () =>
    {
        const target = index + Number(button.dataset.profileViewerStep);
        if (target < 0 || target >= records.length) return;
        index = target;
        show();
        if (button.disabled) (button === next ? previous : next).focus();
    }));
    modalBackdrop.afterClose = () =>
    {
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
                title: peopleText('profile.addSources', 'Add sources'), subtitle: peopleDisplayPersonName(person) || person.name,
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
          aria-label="${escapeHtml(peopleText('profile.timeline', 'Timeline'))}">

          <h3 class="profile-connected-head profile-timeline-head" data-i18n-migrated>
            <span class="profile-connected-title">
              <span class="profile-connected-icon">
                ${icon.clock}
              </span>

              <span>${escapeHtml(peopleText('profile.timeline', 'Timeline'))}</span>
            </span>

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
          aria-label="${escapeHtml(peopleText('profile.familyRelationships', 'Family relationships'))}">

          <h3 class="profile-family-head" data-i18n-migrated>
            <span class="section-title profile-family-title">
              <span
                class="profile-family-title-icon"
                aria-hidden="true">
                ${icon.peoplegroup}
              </span>

              <span>${escapeHtml(peopleText('common.family', 'Family'))}</span>
            </span>

            <button class="panel-action profile-connected-action" type="button" data-profile-add-relative aria-haspopup="dialog" aria-expanded="false">
              ${icon.plus}<span>${escapeHtml(peopleText('profile.addRelative', 'Add relative'))}</span>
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
}

function openProfileFamilyMember(
    personId
)
{
    if (!personId)
    {
        showToast(
            'Placeholder family member; add a linked person later.'
        );

        return;
    }

    if (!getPerson(personId))
    {
        showToast(
            'This family member is not linked to a People profile yet.'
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

