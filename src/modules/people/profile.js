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
                    person.living,
                    person.gender
                )}

                ${connected.photos.length ? `<span
                  class="
                    app-chip
                    app-chip--photos
                  ">
                  ${escapeHtml(peopleText('profile.photosCount', { count: connected.photos.length }))}
                </span>` : ''}

                ${connected.archive.length ? `<span
                  class="
                    app-chip
                    app-chip--files
                  ">
                  ${escapeHtml(peopleText('profile.filesCount', { count: connected.archive.length }))}
                </span>` : ''}

                ${connected.notes.length ? `<span
                  class="
                    app-chip
                    app-chip--notes
                  ">
                  ${escapeHtml(peopleText('profile.notesCount', { count: connected.notes.length }))}
                </span>` : ''}

                ${placeCount ? `<span
                  class="
                    app-chip
                    app-chip--places
                  ">
                  ${escapeHtml(peopleText('profile.placesCount', { count: placeCount }))}
                </span>` : ''}

                ${eventCount ? `<span
                  class="
                    app-chip
                    app-chip--events
                  ">
                  ${escapeHtml(peopleText('profile.eventsCount', { count: eventCount }))}
                </span>` : ''}

                ${sourceCount ? `<span
                  class="
                    app-chip
                    app-chip--sources
                  ">
                  ${escapeHtml(peopleText('profile.sourcesCount', { count: sourceCount }))}
                </span>` : ''}
              </div>
            </div>

            <div class="profile-hero-actions">
              <button class="button primary" type="button" id="profileEditButton">
                ${icon.edit}
                ${escapeHtml(peopleText('profile.editProfile'))}
              </button>

              <button
                class="albums-detail-action"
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
            <div class="person-profile__records">
              ${renderBiographyCard(centralPerson, 'profile')}
              ${renderProfileConnectedCube(centralPerson, connected)}
            </div>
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
    const tooltip = fullValue && value !== '—'
        ? ` tabindex="0" title="${escapeHtml(value)}"`
        : '';
    const attributes = value === '—' ? ' class="profile-info-placeholder"' : tooltip;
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

function renderProfileStatusValue(status, gender)
{
    const safeStatus = status || 'Unknown';
    const label = personLivingStatusText(safeStatus, gender) || personLivingStatusText('Unknown', gender);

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

    const firstDisplay = peopleDisplayPersonSegment(centralPerson, 'first', name.first) || '—';
    const lastDisplay = peopleDisplayPersonSegment(centralPerson, 'last', name.surname) || '—';
    const patronymDisplay = peopleDisplayPersonSegment(centralPerson, 'middle', name.patronym) || '—';
    const maidenDisplay = peopleDisplayPersonSegment(centralPerson, 'maiden', details.maidenName) || '—';
    const prefixDisplay = peopleDisplayPersonSegment(centralPerson, 'prefix', details.prefix) || '—';
    const suffixDisplay = peopleDisplayPersonSegment(centralPerson, 'suffix', details.suffix) || '—';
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
            ${additionalRows.length ? '' : 'no-additional'}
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
                peopleText('editor.middleNamePatronym'),
                patronymDisplay, { fullValue: true, userContent: true }
            )}

            ${person.gender !== 'male' || details.maidenName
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
                    person.living || 'Unknown',
                    person.gender
                )
            )}
            
            ${renderProfileInfoRow(
                peopleText('profile.birthDate'),
                birthLabel || '—'
            )}

            ${renderProfileInfoRow(
                peopleText('common.birthPlace'),
                birthPlaceDisplay || '—', { fullValue: true, userContent: true }
            )}

            ${isDeceased
                ? `
                ${renderProfileInfoRow(
                    peopleText('profile.deathDate'),
                    deathLabel || '—'
                )}

                ${renderProfileInfoRow(
                    peopleText('common.deathPlace'),
                    deathPlaceDisplay || '—', { fullValue: true, userContent: true }
                )}

                ${renderProfileInfoRow(
                    peopleText('profile.deathReason'),
                    details.deathReason || '—', { fullValue: true, userContent: true }
                )}

                ${renderProfileInfoRow(
                    peopleText('facts.burialPlace'),
                    burialPlaceDisplay || '—', { fullValue: true, userContent: true }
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

// Key, icon, title, empty message and add action of each section. Places come
// from facts, so they have no add action (#752).
const profileConnectedCategories = [
    ['photos', 'image', 'profile.photos', 'noPhotos', 'add-photos', 'relationships.addPhotos'],
    ['archive', 'archive', 'profile.archive', 'noFiles', 'add-files', 'profile.addFiles'],
    ['notes', 'note', 'profile.notes', 'noNotes', 'add-note', 'relationships.addNote'],
    ['places', 'mapPin', 'profile.places', 'noPlaces'],
    ['sources', 'archive', 'common.sources', 'noSources', 'add-sources', 'profile.addSources']
];
const profileConnectedPageSize = 8;
let profileConnectedView;
let profileConnectedResizeObserver;

function profileConnectedRecords(person, eventPlaces = getProfileConnectedPlaces(person))
{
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
        photos: getPhotosForPerson(person.id).map(photo => recordPreviewItem('photos', photo)),
        archive: getArchiveFilesForPerson(person.id).map(file => recordPreviewItem('archive', file)),
        notes: getNotesForPerson(person.id).map(note => recordPreviewItem('notes', note)),
        places,
        sources: sourcesForTarget('person', person.id, person.projectId).map(source => recordPreviewItem('sources', source))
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
        <h3 class="profile-connected-head"><span class="profile-connected-title"><span class="profile-connected-icon">${icon.link}</span>${escapeHtml(peopleText('profile.connectedRecords'))}</span>
        </h3>
        <div data-profile-connected-content>${renderProfileConnectedContent(person, records)}</div>
    </section>`;
}

function renderProfileConnectedContent(person, records = profileConnectedRecords(person))
{
    const view = profileConnectedSelection(person, records);
    // Phones open records in the viewer, so only a place keeps its inline map there.
    const selected = view.kind && (view.kind === 'places' || innerWidth > BREAKPOINTS.narrow) && records[view.kind][view.index];
    return `<div class="profile-connected-layout${selected ? '' : ' has-no-preview'}">
        <div class="profile-connected-browser">${profileConnectedCategories.map(([key, glyph, titleKey, emptyKey, action, addKey]) =>
        {
            const expanded = view.expanded.has(key);
            const limit = view.limits[key] || profileConnectedPageSize;
            return `<section class="profile-connected-category">
                <div class="profile-connected-category-head">
                    <button type="button" class="panel-action" data-profile-category="${key}" aria-expanded="${expanded}" aria-controls="profile-connected-${key}">
                        ${icon.chevron}${escapeHtml(peopleText(titleKey))}<span>${records[key].length}</span>
                    </button>
                    ${action ? `<button type="button" class="panel-action" data-profile-resource-action="${action}" aria-label="${escapeHtml(peopleText(addKey))}">${renderPanelButtonLabel(icon.plus, peopleText('common.add'))}</button>` : ''}
                    ${expanded && key === 'places' ? `<button type="button" class="panel-action profile-show-routes" data-profile-show-routes>${icon.route}${escapeHtml(peopleText('profile.showRoutes'))}</button>` : ''}
                </div>
                <div id="profile-connected-${key}" ${expanded ? '' : 'hidden'}>
                ${records[key].length ? `<div class="profile-connected-records${key === 'photos' ? ' is-photo-grid' : ''}">
                ${expanded ? records[key].slice(0, limit).map(item =>
                    `<button type="button" class="profile-connected-record" data-profile-record-kind="${key}" data-profile-record-id="${escapeHtml(item.id)}"
                        aria-pressed="${view.kind === key && view.id === item.id}" title="${escapeHtml(item.title)}">
                        <span class="profile-connected-record-icon">${key === 'photos' ? renderPhotoThumbnail(item.record) : renderProfileConnectedIcon(key, item.record, glyph)}</span>
                        <span class="profile-connected-record-copy"><strong data-user-content>${escapeHtml(item.title)}</strong>${key !== 'photos' && item.meta ? `<small>${escapeHtml(item.meta)}</small>` : ''}</span>
                    </button>`).join('') : ''}
                </div>` : renderInspectorSectionEmpty(i18nT(`tree:inspector.${emptyKey}`))}
                ${expanded && limit < records[key].length ? `<button class="panel-action" type="button" data-profile-more-records="${key}">${escapeHtml(peopleText('common.showMore'))}</button>` : ''}
                </div>
            </section>`;
        }).join('')}</div>
        ${selected ? `<section class="profile-connected-preview${profileConnectedHasExcerpt(view.kind, selected.record) ? ' is-excerpt' : ''}" aria-label="${escapeHtml(peopleText('profile.preview'))}">
            <div class="profile-connected-preview-frame">
            <div class="profile-connected-preview-head">
                <h4 data-user-content title="${escapeHtml(selected.title)}">${escapeHtml(selected.title)}</h4>
                <div class="profile-connected-preview-actions">
                    ${view.kind === 'places'
                        ? `<button type="button" class="control-icon-button" data-profile-edit-record aria-label="${escapeHtml(peopleText('common.edit'))}" title="${escapeHtml(peopleText('common.edit'))}">${icon.edit}</button>
                            <button type="button" class="panel-action" data-profile-view-place>${renderPanelButtonLabel(icon.mapPin, peopleText('profile.showOnMap'))}</button>`
                        : `<button type="button" class="control-icon-button" data-profile-view-record aria-label="${escapeHtml(peopleText('profile.openFullView'))}" title="${escapeHtml(peopleText('profile.openFullView'))}">${icon.expand}</button>
                            ${renderRecordPreviewActions(profileConnectedActions(person, view.kind))}`}
                </div>
            </div>
            <div class="profile-connected-preview-body record-preview-inline">
                ${renderProfileConnectedRecord(view.kind, selected)}
                ${profileConnectedHasExcerpt(view.kind, selected.record) ? `<button type="button" class="panel-action record-preview-more" data-profile-view-record>${renderPanelButtonLabel(icon.expand, peopleText('profile.openFullView'))}</button>` : ''}
            </div>
            </div>
        </section>` : ''}
    </div>`;
}

// Notes and readable documents are clipped to an excerpt in the inline preview (#738).
function profileConnectedHasExcerpt(kind, record)
{
    return kind === 'notes' || (kind === 'archive' && archiveCanViewFile(record) && !recordPreviewIsMedia(kind, record));
}

function profileConnectedActions(person, kind)
{
    const open = {
        photos: id => openAlbumsForPhoto(id),
        archive: id => openFamilyArchiveItem(id),
        notes: id => openCentralNoteFromContext(id, { type: 'person', id: person.id }),
        sources: id => openConnectedSource(id, person.projectId)
    }[kind];
    if (!open) return [];
    return [
        { id: 'open', label: recordPreviewOpenLabel(kind), icon: 'openlink', run: item => open(item.id) },
        { id: 'edit', label: peopleText('common.edit'), icon: 'edit', run: item => openProfileConnectedRecordEditor(person, kind, item.id) },
        { id: 'unlink', label: i18nT('common:links.remove'), icon: 'unlink', run: item => unlinkProfileConnectedRecord(person, kind, item.id) }
    ];
}

function unlinkProfileConnectedRecord(person, kind, recordId)
{
    const context = { contextType: 'person', contextId: person.id, onUnlinked: renderAfterPersonConnectedResourcesChanged };
    if (kind === 'photos') removePhotoPersonTag(recordId, person.id);
    if (kind === 'archive') openConnectedFileUnlinkConfirm({ ...context, fileId: recordId });
    if (kind === 'notes') openConnectedNoteUnlinkConfirm({ ...context, noteId: recordId });
    if (kind === 'sources') openConnectedSourceUnlinkConfirm({
        sourceId: recordId, targetType: 'person', targetId: person.id,
        projectId: person.projectId, onUnlinked: renderAfterPersonConnectedResourcesChanged
    });
}

// Edit opens the record's own editor over the profile (#1081): no module switch or history entry.
// Save draws the profile again with its selection, open sections and scroll, and focus goes back
// to Edit; Cancel changes nothing and the dialog returns focus itself.
function openProfileConnectedRecordEditor(person, kind, recordId)
{
    const item = profileConnectedRecords(person)[kind]?.find(record => record.id === recordId);
    if (!item?.record || item.record.projectId !== person.projectId)
    {
        showToast(peopleText('profile.connectedRecordUnavailable'));
        return;
    }
    const onSaved = () => refreshProfileAfterConnectedEdit(kind);
    if (kind === 'photos') openAlbumsPhotoEditModal({ photoId: recordId, focus: 'date', onSaved });
    if (kind === 'archive') openArchiveFileEditModal(recordId, { focus: 'date', onSaved });
    if (kind === 'sources') openArchiveSourceModal(recordId, { onSaved });
    if (kind === 'notes') openNoteEditModal(recordId, { projectId: person.projectId, onSaved });
    if (kind === 'places') openPlaceModal(recordId, { completion: { onComplete: onSaved, onCancel: null } });
}

// The whole profile is drawn again, as after linking or unlinking, so place names and other
// linked details elsewhere on the page follow the edit.
function refreshProfileAfterConnectedEdit(kind)
{
    if (state.activeModule !== 'People' || state.peopleView !== 'profile') return;
    const scrollTop = main.scrollTop;
    renderPeople();
    main.scrollTop = scrollTop;
    requestAnimationFrame(() =>
    {
        main.scrollTop = scrollTop;
        const explorer = main.querySelector('[data-profile-connected-explorer]');
        (explorer?.querySelector(kind === 'places' ? '[data-profile-edit-record]' : '[data-record-preview-action="edit"]')
            || explorer?.querySelector('[data-profile-record-id][aria-pressed="true"]'))?.focus({ preventScroll: true });
    });
}

function renderProfileConnectedIcon(kind, record, glyph)
{
    if (kind === 'archive') return archiveFileIcon(record);
    if (kind === 'notes') return renderRelatedNoteIcon();
    if (kind === 'places') return `<span class="notes-place-icon" aria-hidden="true">${icon[glyph]}</span>`;
    return `<span class="connected-source-icon-record" aria-hidden="true">${icon[glyph]}</span>`;
}

function renderProfileConnectedRecord(kind, item)
{
    if (kind !== 'places') return renderRecordPreviewContent(kind, item);
    const record = item.record;
    const paragraph = (text, userContent = false) => text ? `<p${userContent ? ' data-user-content' : ''}>${escapeHtml(text)}</p>` : '';
    const point = placeLatLng(record);
    const details = [placeSecondaryName(placeDisplayRecord(record)), placeCountry(record)].filter(Boolean);
    const canLoadMap = point && placesMapAdapter.supportedProtocol();
    return `<div class="profile-connected-map-preview">
        <div class="profile-connected-map-fallback" data-profile-map-status>${icon.mapPin}
            <span>${escapeHtml(canLoadMap ? peopleText('profile.loadingMap') : point ? peopleText('profile.mapPreviewUnavailable') : peopleText('profile.noCoordinates'))}</span>
        </div>
        ${canLoadMap ? '<div class="profile-connected-map" data-profile-place-map></div>' : ''}
    </div>
    <div class="record-preview-details">
        ${paragraph(point?.join(', '))}
        ${paragraph([...new Set(details)].join(' · '), true)}
        ${paragraph(record.description || record.notes, true)}
    </div>`;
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
    if (!item) return;
    if (kind === 'places') mountProfileConnectedMap(preview.querySelector('[data-profile-place-map]'), item.record);
    else mountRecordPreviewContent(preview, kind, item, true);
}

function openProfileConnectedViewer(person, explorer)
{
    const view = profileConnectedView;
    const category = view.kind;
    const items = profileConnectedRecords(person)[category];
    if (!items?.length) return;
    const scrollTop = main.scrollTop;
    openRecordPreviewViewer({
        kind: category, items, index: view.index, projectId: person.projectId,
        actions: () => profileConnectedActions(person, category),
        onClose: (index, id) =>
        {
            if (!explorer.isConnected) return;
            view.index = index;
            view.id = id;
            view.expanded.add(category);
            explorer.querySelector('[data-profile-connected-content]').innerHTML = renderProfileConnectedContent(person);
            mountProfileConnectedPreview(explorer);
            explorer.querySelector('[data-profile-view-record]')?.focus({ preventScroll: true });
            main.scrollTop = scrollTop;
        }
    });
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
        if (button.hasAttribute('data-profile-show-routes'))
        {
            showPersonRoutesOnMap(person.id);
            return;
        }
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
        if (button.dataset.recordPreviewAction)
        {
            profileConnectedActions(person, view.kind).find(action => action.id === button.dataset.recordPreviewAction)?.run({ id: view.id });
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
            // Phones open the record in the viewer instead of a long inline preview.
            if (innerWidth <= BREAKPOINTS.narrow && profileRecordKind !== 'places')
            {
                const index = profileConnectedRecords(person)[profileRecordKind]?.findIndex(item => item.id === profileRecordId) ?? -1;
                if (index < 0) return;
                Object.assign(view, { kind: profileRecordKind, id: profileRecordId, index });
                openProfileConnectedViewer(person, explorer);
                return;
            }
            // Keep the selected row in place so a second click can complete a double-click.
            if (view.kind === profileRecordKind && view.id === profileRecordId) return;
            view.kind = profileRecordKind;
            view.id = profileRecordId;
            focus = '[data-profile-record-id][aria-pressed="true"]';
        }
        else return;
        explorer.querySelector('[data-profile-connected-content]').innerHTML = renderProfileConnectedContent(person);
        mountProfileConnectedPreview(explorer);
        explorer.querySelector(focus)?.focus({ preventScroll: true });
    });
    // Double-clicking a record opens it in the preview viewer; Places have no viewer.
    explorer.addEventListener('dblclick', event =>
    {
        const row = event.target.closest('[data-profile-record-kind]');
        const kind = row?.dataset.profileRecordKind;
        if (!kind || kind === 'places') return;
        const view = profileConnectedView;
        const index = profileConnectedRecords(person)[kind]?.findIndex(item => item.id === row.dataset.profileRecordId) ?? -1;
        if (index < 0) return;
        Object.assign(view, { kind, id: row.dataset.profileRecordId, index });
        openProfileConnectedViewer(person, explorer);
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
    bindBiographyCard(person.id, 'profile');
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

