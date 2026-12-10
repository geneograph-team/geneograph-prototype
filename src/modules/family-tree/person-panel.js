const CONNECTED_NOTES_PREVIEW_LIMIT = 3;

function getArchiveFilesForPerson(
    personId,
    {
        includeDeleted =
            false
    } = {}
)
{
    const person =
        getPerson(
            personId
        );

    if (!person)
    {
        return [];
    }

    const projectId =
        person.projectId
        || currentProjectId();

    return (
        sampleData.archiveFiles
        || []
    )
        .filter(file =>
            (
                includeDeleted
            || !file.deleted
            )
          && (
              !file.projectId
            || file.projectId
              === projectId
          )
        )
        .filter(file =>
            (
                file.linkedPersonIds
            || []
            ).includes(
                person.id
            )
        );
}

function openPersonFilesModal(
    personId
)
{
    const person =
        getPerson(
            personId
        );

    if (!person)
    {
        showToast(
            i18nT('people:common.personRecordNotFound')
        );

        return;
    }

    const name =
        formatPersonFullName(person)
        || person.name
        || 'this person';

    const existingFileIds =
        getArchiveFilesForPerson(
            person.id
        ).map(file =>
            file.id
        );

    openConnectedFilesModal({
        projectId:
          person.projectId
          || currentProjectId(),

        title:
          `Add files to ${name}`,

        subtitle:
          name,

        existingFileIds,

        onSave:
          (fileIds, context) =>
          {
              const currentPerson =
                  getPerson(
                      person.id
                  );

              if (!currentPerson)
              {
                  return {
                      ok:
                  false
                  };
              }

              const writes =
                  context.changes.decisions.map(({ id: fileId, linked }) => ({
                      ownerType:
                  'file',

                      ownerId:
                  fileId,

                      entityType:
                  'person',

                      entityId:
                  currentPerson.id,

                      shouldLink:
                  linked
                  }));

              const committed =
                  archiveSetConnectionsAtomically(
                      writes
                  );

              return {
                  ...committed,

                  ok:
                committed.ok
              };
          },

        afterSave:
          () =>
          {
              renderAfterPersonConnectedResourcesChanged();
          },
    });
}

function getNotesForPerson(
    personId,
    options = {}
)
{
    return getNotesForEntity(
        'person',
        personId,
        options
    );
}

function renderPersonPhotoUnlinkButton(
    photo,
    personId
)
{
    if (!photo?.id || !personId)
    {
        return '';
    }

    const photoLabel =
        photoDisplayTitle(photo)
        || peopleText('profile.photo');

    const personLabel = personDisplayName(personId);

    return `
        <button
          class="
            connected-note-unlink
            connected-photo-unlink
          "
          type="button"
          data-person-photo-unlink="${escapeHtml(
                photo.id
            )}"
          data-person-photo-unlink-person="${escapeHtml(
                personId
            )}"
          aria-label="${escapeHtml(i18nT('tree:inspector.unlinkPhotoFrom', { photo: photoLabel, person: personLabel }))}"
          title="${escapeHtml(i18nT('tree:inspector.unlinkPhoto'))}">

          ${icon.unlink}
        </button>
      `;
}

function renderFamilyPhotos(person, linkedPhotos)
{
    const photos = linkedPhotos.slice(0, RIGHT_SIDEBAR_LIMITS.photos);

    if (!photos.length)
    {
        return `
          <div class="panel-muted">${escapeHtml(i18nT('tree:inspector.noPhotos'))}</div>
        `;
    }

    return `
        <div class="connected-photo-grid">
          ${photos
                .map(photo =>
                {
                    const label =
                        photoDisplayTitle(photo)
                || peopleText('profile.photo');

                    return `
                <div
                  class="
                    person-connected-photo-item
                    family-connected-photo-item
                  ">

                  <button
                    class="connected-photo-button"
                    type="button"
                    data-family-photo="${escapeHtml(
                        photo.id
                    )}"
                    title="${escapeHtml(
                        label
                    )}"
                    aria-label="${escapeHtml(i18nT('tree:inspector.openNamed', { name: label }))}">

                    ${renderPhotoThumbnail(
                        photo,
                        { label }
                    )}
                  </button>

                  ${renderPersonPhotoUnlinkButton(
                        photo,
                        person.id
                    )}
                </div>
              `;
                })
                .join('')}
        </div>
      `;
}

function renderFamilyArchiveItems(person, linkedFiles)
{
    const files = linkedFiles.slice(0, RIGHT_SIDEBAR_LIMITS.files);

    if (!files.length)
    {
        return `
          <div class="panel-muted">${escapeHtml(i18nT('tree:inspector.noFiles'))}</div>
        `;
    }

    return renderConnectedFileList({
        files,

        contextType:
          'person',

        contextId:
          person?.id
          || '',

        emptyText:
          i18nT('tree:inspector.noFiles')
    });
}

function renderFamilyNotes(person, notes)
{
    if (!notes.length)
    {
        return `
          <div class="panel-muted">${escapeHtml(i18nT('tree:inspector.noNotes'))}</div>
        `;
    }

    return renderConnectedNoteList({
        notes,

        contextType:
          'person',

        contextId:
          person?.id || '',

        limit:
          RIGHT_SIDEBAR_LIMITS
              .notes,

        emptyText:
          i18nT('tree:inspector.noNotes')
    });
}

function openPersonNotesModal(
    personId,
    context = 'tree'
)
{
    const person =
        getPerson(
            personId
        );

    if (!person)
    {
        showToast(
            i18nT('people:common.personRecordNotFound')
        );

        return;
    }

    /*
        The same sidebar renderer is used by:
        - Family Tree: "tree"
        - People preview: "people"
      */
    const profileContext =
        context === 'profile';

    const sidebarContext =
        context === 'people'
            ? 'people'
            : 'tree';

    const personLabel = rpRecordPickerLabel('person', person);

    const existingNoteIds =
        getNotesForPerson(
            person.id
        ).map(note =>
            note.id
        );

    openNoteLinkPickerModal({
        projectId:
          person.projectId
          || currentProjectId(),

        title:
          'Add note',

        targetLabel: personLabel,

        searchPlaceholder:
          'Search by title, content, person, place, or source',

        existingNoteIds,

        /*
          Keep person-sidebar linking aligned with
          Albums: archived Notes are not offered as
          new links.
        */
        includeArchived:
          false,

        existingStatus:
          'Already linked',

        existingMetaLabel:
          'already linked',

        createLabel:
          'Create linked note',

        onCreate:
          () =>
              openNewNoteForContext(
                  'person',
                  person.id
              ),

        onSave:
          selectedNoteIds =>
          {
              const currentPerson =
                  getPerson(
                      person.id
                  );

              if (!currentPerson)
              {
                  showToast(
                      i18nT('tree:inspector.personUnavailable')
                  );

                  return false;
              }

              selectedNoteIds.forEach(
                  noteId =>
                  {
                      const note =
                          getNote(
                              noteId,
                              {
                                  projectId:
                        person.projectId
                        || currentProjectId(),

                                  includeArchived:
                        false
                              }
                          );

                      if (!note)
                      {
                          return;
                      }

                      const currentPersonIds =
                          Array.isArray(
                              note.linkedPersonIds
                          )
                              ? note.linkedPersonIds
                              : [];

                      setNoteEntityLinks(
                          note.id,
                          'person',
                          [
                              ...new Set([
                                  ...currentPersonIds,
                                  currentPerson.id
                              ])
                          ],
                          {
                              projectId:
                      note.projectId
                          }
                      );
                  }
              );

              return true;
          },

        afterSave:
          () =>
          {
              if (profileContext)
              {
                  const profileScrollTop =
                      main.scrollTop;

                  renderPeople();

                  requestAnimationFrame(
                      () =>
                      {
                          main.scrollTop =
                              profileScrollTop;

                          main
                              .querySelector(
                                  '[data-profile-resource-action="add-note"]'
                              )
                              ?.focus({
                                  preventScroll: true
                              });
                      }
                  );

                  return;
              }

              /*
              Keep the Notes accordion open and refresh
              only the sidebar that launched the modal.
            */
              state.inspectorSections
                  .notes = true;

              rerenderPersonSidebarContext(
                  sidebarContext,
                  {
                      preserveScroll:
                  true,

                      scrollSectionId:
                  'notes',

                      focusSectionId:
                  'notes'
                  }
              );
          },
    });
}

function openFamilyPhoto(photoId)
{
    openAlbumsForPhoto(photoId);
}

function openFamilyArchiveItem(
    fileId
)
{
    if (!fileId)
    {
        showToast(
            i18nT('tree:inspector.archivePreviewSimulated')
        );

        return;
    }

    const file =
        archiveFileById(
            fileId
        );

    openArchiveLocation(
        {
            view:
            'files',

            folderId:
            archiveFileFolderId(
                file
            ),

            search:
            '',

            fileFilters:
            archiveFileFiltersWithDefaults(
                {}
            ),

            filterPresentation:
            'flat',

            filterScopeFolderId:
            null,

            selectedFileId:
            file?.id
            || null,

            inspectorCollapsed:
            false
        },
        {
            expandCurrent:
            true
        }
    );
}


function cleanFamilyTreeHeroDate(value)
{
    const clean = cleanGenealogyDateText(value);
    return clean && !/placeholder/i.test(clean) ? clean : i18nT('tree:inspector.unknownDate');
}

function cleanFamilyTreeHeroPlace(value)
{
    const clean = String(value || '').trim();
    if (!clean || /placeholder/i.test(clean)) return '';
    return clean;
}

function familyTreeHeroAgeSuffix(age)
{
    return age !== null && age !== undefined ? ' ' + i18nT('tree:inspector.ageSuffix', { age }) : '';
}

function renderFamilyTreeHeroLifeDetails(person)
{
    const status = normalizeLivingStatus(person.status || person.living);
    const birthDate = parsePeoplePrototypeDate(person.birth);
    const deathDate = parsePeoplePrototypeDate(person.death);
    const central = person.id ? getPerson(person.id) : null;
    const birthAge = status === 'Deceased' ? null : genealogyAgeRange(central?.birth || person.birth);
    const deathAge = status === 'Deceased' ? genealogyAgeRange(central?.birth || person.birth, central?.death || person.death) : null;
    const rows = [
        {
            label: i18nT('tree:inspector.born'),
            date: `${cleanFamilyTreeHeroDate(central ? formatGenealogyDateLabel(central.birth) : person.birth)}${familyTreeHeroAgeSuffix(birthAge)}`,
            place: cleanFamilyTreeHeroPlace(central
                ? peopleDisplayPlaceEvent('person', central, 'birth.placeText', central.birth?.placeId, central.birth?.placeText || '')
                : person.place) || cleanFamilyTreeHeroPlace(person.place)
        }
    ];

    if (status === 'Deceased')
    {
        rows.push({
            label: i18nT('tree:inspector.deceased'),
            date: `${cleanFamilyTreeHeroDate(central ? formatGenealogyDateLabel(central.death) : person.death)}${familyTreeHeroAgeSuffix(deathAge)}`,
            place: cleanFamilyTreeHeroPlace(central
                ? peopleDisplayPlaceEvent('person', central, 'death.placeText', central.death?.placeId, central.death?.placeText || '')
                : person.deathPlace) || cleanFamilyTreeHeroPlace(person.deathPlace)
        });
    }

    return `<div class="tree-person-life">${rows.map(row => `<div class="tree-person-life-line"><div><strong>${escapeHtml(row.label)}:</strong> ${escapeHtml(row.date)}</div>${row.place ? `<div class="tree-person-life-place" data-user-content>${escapeHtml(row.place)}</div>` : ''}</div>`).join('')}</div>`;
}

function renderFamilyTreePersonHero(person, { photoCount, fileCount, noteCount }, context = 'tree')
{
    const status = person.status || person.living;
    const photoCountLabel = peopleText('profile.photosCount', { count: photoCount });
    const fileCountLabel = peopleText('profile.filesCount', { count: fileCount });
    const noteCountLabel = peopleText('profile.notesCount', { count: noteCount });

    const viewState = treeProjectViewState();
    const isFocusPerson = viewState.focusPersonId === person.id;
    const focusLabel = context === 'people' ? peopleText('review.showInFamilyTree')
        : i18nT(isFocusPerson ? 'tree:inspector.focusedCenter' : 'tree:inspector.focusPerson');

    return `
        <div
          class="
            people-hero
            tree-person-hero
          ">

          <div class="tree-person-hero-top">
            <div class="tree-person-hero-leading">
              <button
                class="
                  people-collapse-button
                  people-sidebar-toggle-icon
                  people-sidebar-toggle-collapse
                "
                type="button"
                id="collapseInspector"
                aria-label="${escapeHtml(i18nT('tree:inspector.collapseSidebar'))}">

                ${icon.doublechevronSidebar}
              </button>

              ${isFocusPerson
                    ? `<button class="tree-focus-status" type="button" data-tree-hero-center="${escapeHtml(person.id)}" aria-label="${escapeHtml(focusLabel)}" title="${escapeHtml(focusLabel)}"><span class="tree-hero-focus-icon" aria-hidden="true">${icon.focus}</span><span>${escapeHtml(i18nT('tree:inspector.focused'))}</span></button>`
                    : `<button class="tree-focus-button" type="button" data-tree-hero-focus="${escapeHtml(person.id)}" aria-label="${escapeHtml(focusLabel)}" title="${escapeHtml(focusLabel)}"><span class="tree-hero-focus-icon" aria-hidden="true">${icon.focus}</span></button>`}
            </div>

            <div class="tree-person-hero-actions">
              <button
                class="text-action tree-person-hero-profile"
                type="button"
                data-tree-view-profile="${escapeHtml(person.id)}"

                aria-label="${escapeHtml(`${peopleText('directory.viewProfile')}: ${peopleDisplayPersonName(person)}`)}">
                <span>${escapeHtml(peopleText('directory.viewProfile'))}</span>
              </button>
            </div>
          </div>

          <div class="tree-person-hero-main">
            ${renderEditablePersonAvatar(
                person,
                'tree-person-hero-photo'
            )}

            <div class="tree-person-hero-copy">
              <h2 data-user-content>
                ${escapeHtml(peopleDisplayPersonName(person))}
              </h2>

              ${renderPeopleRelationshipLine(person.id)}

              ${renderFamilyTreeHeroLifeDetails(
                    person
                )}
            </div>
          </div>

          <div
            class="
              tree-person-hero-tags
              app-chip-row
              app-chip-row--on-accent
            ">

            ${renderLivingStatusChip(
                status
            )}

            <button
              class="
                app-chip
                app-chip--photos
              "
              type="button"
              data-person-chip-section="photos"
              aria-controls="section-photos"
              aria-label="${escapeHtml(i18nT('tree:inspector.showNamed', { label: photoCountLabel }))}">
              ${escapeHtml(photoCountLabel)}
            </button>

            <button
              class="
                app-chip
                app-chip--files
              "
              type="button"
              data-person-chip-section="archive"
              aria-controls="section-archive"
              aria-label="${escapeHtml(i18nT('tree:inspector.showNamed', { label: fileCountLabel }))}">
              ${escapeHtml(fileCountLabel)}
            </button>

            <button
              class="
                app-chip
                app-chip--notes
              "
              type="button"
              data-person-chip-section="notes"
              aria-controls="section-notes"
              aria-label="${escapeHtml(i18nT('tree:inspector.showNamed', { label: noteCountLabel }))}">
              ${escapeHtml(noteCountLabel)}
            </button>
          </div>
        </div>
      `;
}

function personSidebarTreePerson(personOrId)
{
    const personId = typeof personOrId === 'string' ? personOrId : personOrId?.id;
    return personById(personId);
}

function renderPersonInsightsSection(person)
{
    if (!person?.id || typeof getPersonInsights !== 'function')
        return renderInspectorSection('insights', i18nT('tree:inspector.insights'), i18nT('tree:inspector.noIssues'), `<div class="panel-muted">${escapeHtml(i18nT('tree:inspector.noInconsistencies'))}</div>`);

    const projectId = person.projectId || currentProjectId();
    const { status, hasCompletedScan, items, counts } = getPersonInsights(projectId, person.id);
    const meta = status === 'error'
        ? i18nT('tree:inspector.checkFailed')
        : !hasCompletedScan
            ? i18nT('tree:inspector.checking')
            : status === 'stale' && !items.length
                ? i18nT('tree:inspector.updating')
                : counts.active > 0
                    ? i18nT('tree:inspector.issueCount', { count: counts.active })
                    : i18nT('tree:inspector.noIssues');

    let body = '';
    if (status === 'error')
    {
        body = `<div class="person-insights-empty">
            <div class="panel-muted">${escapeHtml(i18nT('tree:inspector.couldNotCheck'))}</div>
            <button class="link" type="button" data-person-insight-review="${escapeHtml(person.id)}">${escapeHtml(peopleText('review.openInReviewCenter'))}</button>
        </div>`;
    }
    else if (!hasCompletedScan)
    {
        body = `<div class="panel-muted">${escapeHtml(peopleText('review.checkingRecords'))}</div>`;
    }
    else if (!items.length && status !== 'current')
    {
        body = `<div class="panel-muted">${escapeHtml(peopleText('review.updatingResults'))}</div>`;
    }
    else if (!items.length)
    {
        const qualifiers = [];
        if (counts.dismissed > 0) qualifiers.push(peopleText('review.dismissedCount', { count: counts.dismissed }));
        if (counts.disabledRules > 0) qualifiers.push(i18nT('tree:inspector.rulesDisabled', { count: counts.disabledRules }));
        body = `<div class="person-insights-positive">
            <p class="panel-muted">${escapeHtml(i18nT('tree:inspector.noInconsistencies'))}${qualifiers.length ? ` (${escapeHtml(qualifiers.join(' · '))})` : ''}</p>
            ${counts.dismissed > 0 ? `<button class="link" type="button" data-person-insight-review-dismissed="${escapeHtml(person.id)}">${escapeHtml(i18nT('tree:inspector.viewDismissed'))}</button>` : ''}
        </div>`;
    }
    else
    {
        body = `${status === 'stale' ? `<p class="panel-muted person-insights-stale-note">${escapeHtml(peopleText('review.updatingResults'))}</p>` : ''}<div class="person-insights-list" role="list">
            ${items.map(item =>
            {
                const isContradiction = item.severity === 'contradiction';
                const sevClass = isContradiction ? 'is-contradiction' : 'is-warning';
                const sevLabel = peopleText(isContradiction ? 'review.contradiction' : 'review.warning');
                const formatted = formatInsightFinding(item);
                const rowSub = formatted.subtitle || formatted.summary;
                return `<div class="person-insight-row" role="listitem">
                    <button
                      class="person-insight-row-main"
                      type="button"

                      data-person-insight-review="${escapeHtml(item.id)}"
                      aria-label="${escapeHtml(`${sevLabel}: ${formatted.ruleTitle}`)}">
                      <span class="person-insight-row-head">
                        <span class="person-insight-icon ${sevClass}" title="${escapeHtml(sevLabel)}" aria-hidden="true">${icon.warning || ''}</span>
                        <strong>${escapeHtml(formatted.ruleTitle)}</strong>
                      </span>
                      ${rowSub ? `<span class="person-insight-row-evidence" data-user-content>${escapeHtml(rowSub)}</span>` : ''}
                    </button>
                    <button
                      class="more-button person-insight-more"
                      type="button"
                      data-person-insight-menu="${escapeHtml(item.id)}"
                      aria-haspopup="menu"
                      aria-expanded="false"
                      aria-label="${escapeHtml(i18nT('tree:inspector.actionsFor', { title: formatted.ruleTitle }))}">${icon.more}</button>
                </div>`;
            }).join('')}
        </div>`;
    }

    return renderInspectorSection('insights', i18nT('tree:inspector.insights'), meta, body);
}

function syncPersonSidebarInsightsSection(context = 'tree')
{
    const root = typeof getPersonSidebarElement === 'function' ? getPersonSidebarElement(context) : null;
    if (!root) return;
    const selectedId = typeof personSidebarSelectedId === 'function' ? personSidebarSelectedId(context) : '';
    const person = selectedId ? getPerson(selectedId) : null;
    const sectionBody = root.querySelector('#section-insights');
    const existingSection = sectionBody?.closest('.panel-section');
    if (!person || !existingSection) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = renderPersonInsightsSection(person).trim();
    const nextSection = tpl.content.firstElementChild;
    if (!nextSection) return;
    existingSection.replaceWith(nextSection);
    if (typeof bindPersonSidebarInsights === 'function') bindPersonSidebarInsights(root, context);
}


function renderPersonSidebar(
    personOrId,
    context = 'tree',
    preparedPerson = null
)
{
    const isPeopleContext =
        context === 'people';

    const person = preparedPerson ||
        personSidebarTreePerson(
            personOrId
        );

    const contextAttribute = `
        data-person-sidebar-context="${
            escapeHtml(context)
        }"
      `;

    if (!person)
    {
        return `
          <aside
            class="
              tree-inspector
              family-person-pane
              ${
                    isPeopleContext
                        ? 'people-person-sidebar'
                        : ''
                }
            "
            ${contextAttribute}
            aria-label="${escapeHtml(i18nT('tree:inspector.selectedPersonDetails'))}">
            <div class="panel-muted">${escapeHtml(i18nT('tree:inspector.selectPersonPrompt'))}</div>
          </aside>
        `;
    }

    if (
        !isPeopleContext
        && state.treeInspectorCollapsed
    )
    {
        return `
          <aside
            class="tree-inspector tree-inspector-collapsed"
            ${contextAttribute}
            aria-label="${escapeHtml(i18nT('tree:inspector.collapsedInspector'))}">
            <button
              class="inspector-restore person-sidebar-restore-button sidebar-toggle-icon sidebar-toggle-icon-restore"
              type="button"
              id="restoreInspector"
              aria-label="${escapeHtml(i18nT('tree:inspector.showSidebar'))}">
              ${icon.doublechevronSidebar}
            </button>
          </aside>
        `;
    }

    if (
        isPeopleContext
        && state.peoplePreviewCollapsed
    )
    {
        return `
          <aside
            class="
              tree-inspector
              family-person-pane
              people-person-sidebar
              collapsed
            "
            ${contextAttribute}
            aria-label="${escapeHtml(i18nT('tree:inspector.collapsedSidebar'))}">

            <button
              class="
                inspector-restore
                person-sidebar-restore-button
                sidebar-toggle-icon
                sidebar-toggle-icon-restore
              "
              type="button"
              id="restoreInspector"
              aria-label="${escapeHtml(i18nT('tree:inspector.showSidebar'))}">
              ${icon.doublechevronSidebar}
            </button>
          </aside>
        `;
    }

    const actionsContent = `<div class="panel-actions">
        <button class="button primary" type="button" id="quickEdit">
          ${renderPanelButtonLabel(icon.edit, i18nT('tree:inspector.quickEdit'))}
        </button>
        <button class="button secondary" type="button" id="familyMoreActions" aria-haspopup="menu" aria-expanded="false">
          ${renderPanelButtonLabel(icon.more, peopleText('profile.moreActions'))}
        </button>
        <button class="button secondary" type="button" id="addRelative">
          ${renderPanelButtonLabel(icon.addperson, peopleText('profile.addRelative'))}
        </button>
        <button class="button secondary" type="button" id="connectRelative">
          ${renderPanelButtonLabel(icon.link, i18nT('tree:inspector.connectRelative'))}
        </button>
      </div>`;

    const timelineContent = renderFamilyTreeTimeline(person.id);
    const groups = getRelationshipGroups(person.id);
    const relationshipsContent = renderRelationships(person.id, groups);
    const relationshipsCount = relationshipCount(person.id, groups);
    const photos = getPhotosForPerson(person.id);
    const files = getArchiveFilesForPerson(person.id);
    const notes = getNotesForPerson(person.id);
    const photosContent = renderFamilyPhotos(person, photos);
    const archiveContent = renderFamilyArchiveItems(person, files);
    const notesContent = renderFamilyNotes(person, notes);
    const photoCount = photos.length;
    const archiveCount = files.length;
    const noteCount = notes.length;
    const centralPerson =
        getPerson(
            person.id
        );

    const personSources =
        centralPerson
            ? sourcesForTarget(
                'person',
                centralPerson.id,
                centralPerson.projectId
            )
            : [];

    const sourceCount =
        personSources.length;

    const sourcesContent =
        centralPerson
            ? renderConnectedSourceList({
                targetType:
                'person',

                targetId:
                centralPerson.id,

                projectId:
                centralPerson.projectId,

                sources:
                personSources,

                limit: RIGHT_SIDEBAR_LIMITS.sources,
                showAllWhenEmpty: true,

                emptyText:
                i18nT('tree:inspector.noSources')
            })
            : renderInspectorSectionEmpty(
                i18nT('tree:inspector.noSources')
            );
    const contextClass = isPeopleContext ? ' people-person-sidebar' : '';

    return `
        <aside
          class="tree-inspector family-person-pane${contextClass}"
          ${contextAttribute}
          aria-label="${escapeHtml(i18nT('tree:inspector.selectedPersonDetails'))}">
        ${renderFamilyTreePersonHero(person, { photoCount, fileCount: archiveCount, noteCount }, context)}
        <div class="family-person-actions">${actionsContent}</div>
        ${renderPersonInsightsSection(centralPerson || person)}
        ${renderInspectorSection(
            'timeline',
            peopleText('profile.timeline'),
            '',
            timelineContent,
            `<button
            class="panel-action"
            type="button"
            data-person-add-fact>
            ${renderPanelButtonLabel(
                icon.plus,
                peopleText('profile.addFact')
            )}
          </button>`,
            { inlineAction: true }
        )}
        ${renderInspectorSection(
            'relationships',
            peopleText('relationships.title'),
            i18nT('tree:inspector.connectionsCount', { count: relationshipsCount }),
            relationshipsContent,
            `<button class="panel-action" type="button" data-manage-relationships="${escapeHtml(person.id)}" aria-label="${escapeHtml(peopleText('common.edit'))}" title="${escapeHtml(peopleText('common.edit'))}">${renderPanelButtonLabel(icon.edit, peopleText('common.edit'))}</button>`,
            { inlineAction: true }
        )}
        ${renderInspectorSection(
            'photos',
            peopleText('profile.photos'),
            peopleText('profile.photosCount', { count: photoCount }),
            photosContent,
            `
            <button
              class="panel-action"
              type="button"
              data-person-add-photos="${
                    escapeHtml(person.id)
                }">
              ${renderPanelButtonLabel(
                    icon.plus,
                    peopleText('relationships.addPhotos')
                )}
            </button>
          `,
            {
                inlineAction: true,

                footerHtml:
              renderPersonPanelViewAll({
                  resource: 'photos',
                  count: photoCount,
                  personId: person.id
              })
            }
        )}

        ${renderInspectorSection(
            'archive',
            peopleText('profile.archive'),
            peopleText('profile.filesCount', { count: archiveCount }),
            archiveContent,
            `
            <button
              class="panel-action"
              type="button"
              data-person-add-files="${escapeHtml(
                    person.id
                )}">

              ${renderPanelButtonLabel(
                    icon.plus,
                    peopleText('relationships.addFile')
                )}
            </button>
          `,
            {
                inlineAction: true,

                footerHtml:
              renderPersonPanelViewAll({
                  resource: 'archive',
                  count: archiveCount,
                  personId: person.id,
                  showWhenEmpty: true
              })
            }
        )}

        ${renderInspectorSection(
            'notes',
            peopleText('profile.notes'),
            peopleText('profile.notesCount', { count: noteCount }),
            notesContent,
            `
            <button
              class="panel-action"
              type="button"
              data-person-add-note="${escapeHtml(
                    person.id
                )}">
              ${renderPanelButtonLabel(
                    icon.plus,
                    peopleText('relationships.addNote')
                )}
            </button>
          `,
            {
                inlineAction: true,

                footerHtml:
              renderPersonPanelViewAll({
                  resource: 'notes',
                  count: noteCount,
                  personId: person.id,
                  showWhenEmpty: true
              })
            }
        )}
        ${renderInspectorSection(
            'sources',
            peopleText('common.sources'),
            peopleText('profile.sourcesCount', { count: sourceCount }),
            sourcesContent,
            centralPerson
                ? `
              <button
                class="panel-action"
                type="button"
                data-person-manage-sources="${escapeHtml(
                    centralPerson.id
                )}">

                ${renderPanelButtonLabel(
                    icon.plus,
                    i18nT('tree:inspector.addSource')
                )}
              </button>
            `
                : '',
            {
                inlineAction:
              true
            }
        )}
      </aside>`;
}

// Life order for events without a date: birth, baptism, life events, death, burial.
function timelineEventLifeRank(event)
{
    return { birth: 0, baptism: 1, death: 3, burial: 4 }[event?.type] ?? 2;
}

function compareTimelineEvents(a, b)
{
    return (parseTimelineSortValue(a) - parseTimelineSortValue(b))
        || timelineEventLifeRank(a) - timelineEventLifeRank(b)
        || String(a.id).localeCompare(String(b.id));
}

// Dated events by date (life order breaks ties). An undated event goes in life order:
// before the first dated event of a later stage, so an undated marriage or child's
// birth comes before death, and an undated burial follows the death directly.
function sortTimelineEvents(events)
{
    const dated = [], undated = [];
    for (const event of events) (Number.isFinite(parseTimelineSortValue(event)) ? dated : undated).push(event);
    dated.sort(compareTimelineEvents);
    undated.sort((a, b) => timelineEventLifeRank(a) - timelineEventLifeRank(b) || String(a.id).localeCompare(String(b.id)));
    const sorted = dated;
    for (const event of undated)
    {
        const rank = timelineEventLifeRank(event);
        const death = rank === 4 ? sorted.findLastIndex(item => item.type === 'death') : -1;
        const before = sorted.findIndex(item => timelineEventLifeRank(item) > rank
            && (rank === 4 || Number.isFinite(parseTimelineSortValue(item))));
        const index = death >= 0 ? death + 1 + sorted.slice(death + 1).filter(item => item.type === 'burial'
            && !Number.isFinite(parseTimelineSortValue(item))).length
            : before >= 0 ? before : sorted.length;
        sorted.splice(index, 0, event);
    }
    return sorted;
}

function getFamilyTreeTimelineEvents(personId)
{
    return sortTimelineEvents(getEventsForPerson(personId));
}

function renderFamilyTreeTimeline(personId, events = getFamilyTreeTimelineEvents(personId))
{

    if (!events.length)
    {
        return `<div class="panel-muted">${escapeHtml(i18nT('tree:inspector.noTimeline'))}</div>`;
    }

    return `<div class="timeline">
        ${events.map(event => renderTimelineItem(event, personId)).join('')}
      </div>`;
}

function parseTimelineSortValue(value)
{
    return genealogyDateSortValue(value);
}

function timelineDateLabel(event)
{
    return formatGenealogyDateLabel(event);
}

function timelineYearFromValue(value)
{
    if (!value) return '';
    const date = normalizeGenealogyDateInput(value);
    const year = date.first?.year || date.second?.year;
    return year ? String(year).padStart(4, '0') : '';
}

function timelineYear(event)
{
    return timelineYearFromValue(event) || '—';
}

function timelineEventIcon(event)
{
    const map = {
        birth: icon.birth,
        childBirth: icon.birth,
        marriage: icon.marriage,
        relationship: icon.marriage,
        education: icon.education,
        occupation: icon.work,
        baptism: icon.baptism,
        burial: icon.mapPin,
        customFact: icon.info,
        death: icon.death
    };

    return map[event.type] || icon.clock;
}

function timelineEventColor(event)
{
    const map = {
        marriage: 'amber',
        relationship: 'amber',
        education: 'blue',
        occupation: 'blue',
        baptism: 'blue',
        customFact: 'blue',
        burial: 'gray',
        death: 'gray'
    };

    return map[event.type] || '';
}

function timelineEventIsLasting(event)
{
    return event?.dateKind === 'span' || ['education', 'occupation'].includes(event?.type);
}

function timelineAgeAtEvent(event, personId)
{
    if (!event || event.type === 'birth' || timelineEventIsLasting(event)) return null;

    const person = getPerson(personId);
    if (!person?.birth) return null;

    return genealogyAgeRange(person.birth, event);
}

function timelineAgeLabel(event, personId)
{
    const age = timelineAgeAtEvent(event, personId);
    return age === null ? '' : peopleText('directory.ageDetail', { age });
}

function timelineDateBlockHtml(event, personId)
{
    if (timelineEventIsLasting(event))
    {
        const fromYear = timelineYearFromValue(event.fromDate || event);
        const toYear = timelineYearFromValue(event.toDate);

        if (fromYear && toYear)
        {
            return `<span class="timeline-date-range">
            <span>${escapeHtml(fromYear)}</span>
            <span class="timeline-date-separator">${escapeHtml(i18nT('tree:inspector.rangeTo'))}</span>
            <span>${escapeHtml(toYear)}</span>
          </span>`;
        }

        if (fromYear) return escapeHtml(fromYear);
        if (toYear) return escapeHtml(toYear);

        return '—';
    }

    const year = timelineYear(event);
    const hasYear = Boolean(
        timelineYearFromValue(event)
    );

    const age = hasYear
        ? timelineAgeLabel(event, personId)
        : '';

    return `${escapeHtml(year)}${age ? `<span>${escapeHtml(age)}</span>` : ''}`;
}

function timelineEventDateLine(event)
{
    if (timelineEventIsLasting(event))
    {
        return timelineDateRangeLabel(event.fromDate, event.toDate)
          || '';
    }

    return timelineDateLabel(event) || '';
}

function timelineEventDatePlaceLines(event)
{
    const date = timelineEventDateLine(event);
    return [...date.split('\n'), timelineEventPlaceDisplay(event)].filter(Boolean);
}

// Displayed place of a projected event: the linked place through its display
// owner, otherwise the free text through the owning record's provenance.
function timelineEventPlaceDisplay(event)
{
    const owner = timelineEventFieldOwner(event, 'placeText');
    return cleanEditFieldValue(owner
        ? peopleDisplayPlaceEvent(owner.kind, owner.record, owner.path, event.placeId, event.placeText)
        : peopleDisplayPlaceEvent('', null, '', event?.placeId, event?.placeText));
}

function timelineDetailLines(...values)
{
    return values
        .flat()
        .map(value => cleanEditFieldValue(value))
        .filter(Boolean)
        .map(escapeHtml)
        .join('<br>');
}

// Projected timeline events copy fields from their owning record; resolve each
// displayed field through that record so seeded text localizes and authored text stays as typed.
const TIMELINE_ATTRIBUTE_FIELDS = Object.freeze({
    institutionName: 'institutionName', educationValue: 'value', occupation: 'value', company: 'company',
    description: 'value', notes: 'notes', placeText: 'placeText', title: 'type'
});

function timelineEventFieldOwner(event, key)
{
    const target = event?.editTarget;
    if (!target) return null;
    if (target.kind === 'attribute' && TIMELINE_ATTRIBUTE_FIELDS[key])
        return { kind: 'person', record: getPerson(target.personId), path: `attributes.${target.recordId}.${TIMELINE_ATTRIBUTE_FIELDS[key]}` };
    if (key !== 'placeText') return null;
    if (target.kind === 'birth' || target.kind === 'death')
        return { kind: 'person', record: getPerson(target.personId), path: `${target.kind}.placeText` };
    if (target.kind === 'event')
        return { kind: 'person', record: getPerson(target.personId), path: `events.${target.recordId}.placeText` };
    if (target.kind === 'relationship' && event.familyId)
    {
        const family = centralFamilyRecords().find(item => item.id === event.familyId);
        const familyEventId = String(event.id || '').slice(`event-${event.familyId}-`.length);
        return family ? { kind: 'family', record: family, path: `events.${familyEventId}.placeText` } : null;
    }
    return null;
}

function timelineEventField(event, key)
{
    const raw = event?.[key] ?? '';
    const owner = raw ? timelineEventFieldOwner(event, key) : null;
    return owner?.record
        ? localizedBuiltInSampleField(owner.kind, owner.record, owner.path, { projectId: owner.record.projectId, currentValue: raw })
        : raw;
}

function timelineEventDetail(event, personId)
{
    const datePlaceLines = timelineEventDatePlaceLines(event);
    const factDetail = (...details) =>
    {
        const primary = details.map(cleanEditFieldValue).filter(Boolean);
        const note = String(timelineEventField(event, 'notes') || '');
        const description = String(timelineEventField(event, 'description') || '').trim();
        return [
            timelineDetailLines(primary),
            note.trim() && note.trim() !== description && !primary.includes(note.trim())
                ? escapeHtml(note).replace(/\r\n|\r|\n/g, '<br>') : '',
            timelineDetailLines(datePlaceLines)
        ].filter(Boolean).join('<br>');
    };

    if (event.type === 'childBirth' || event.type === 'marriage' || event.type === 'relationship')
    {
        return timelineDetailLines(eventParticipantLabel(event, personId) || event.description, datePlaceLines);
    }

    if (event.type === 'education')
    {
        return factDetail(timelineEventField(event, 'institutionName'), timelineEventField(event, 'educationValue'));
    }

    if (event.type === 'occupation')
    {
        return factDetail(timelineEventField(event, 'occupation'), timelineEventField(event, 'company'));
    }
    if (event.type === 'customFact')
    {
        return factDetail(timelineEventField(event, 'description'));
    }

    return timelineDetailLines(datePlaceLines);
}

const timelineExpandedEvidence = new Set();

function timelineEvidenceFiles(event)
{
    return (sampleData.archiveFiles || []).filter(file =>
        file.projectId === event.projectId
        && (file.linkedEventIds || []).includes(event.id));
}


function timelineEventTitle(event, personId)
{
    const title = event.title || '';
    // Custom facts keep their authored type; seeded and imported types resolve through their owner.
    if (event.type === 'customFact')
    {
        const target = event.editTarget;
        const record = target?.kind === 'attribute'
            ? getPerson(target.personId)?.attributes?.find(attribute => attribute.id === target.recordId)
            : null;
        return (record?.type === title ? importedRelativeDeathFactTitle(record) : null) ?? timelineEventField(event, 'title');
    }
    if (PROJECTED_EVENT_TITLE_KEYS[title]) return projectedEventTitleText(title);
    const relative = /^Death of (.+)$/i.exec(title);
    if (!relative || i18nIsFallbackLanguage()) return title;

    let role = relative[1].toLowerCase();
    if (role === 'spouse')
    {
        const targetId = event.editTarget?.kind === 'death' && event.editTarget.personId !== personId
            ? event.editTarget.personId : '';
        const relatedIds = [...new Set((event.relatedPersonIds || []).filter(id => id && id !== personId))];
        const participantIds = [...new Set((event.personIds || []).filter(id => id && id !== personId))];
        const deceasedId = targetId || (relatedIds.length === 1 ? relatedIds[0] : '')
            || (!relatedIds.length && participantIds.length === 1 ? participantIds[0] : '');
        const gender = deceasedId ? String(getPerson(deceasedId)?.gender || '').toLowerCase() : '';
        if (gender === 'male') role = 'husband';
        if (gender === 'female') role = 'wife';
    }

    return localizedRelativeDeathTitle(role) ?? title;
}

function renderTimelineItem(
    event,
    personId
)
{
    const sources =
        sourcesForTarget(
            'event',
            event.id,
            event.projectId
        );
    const files = timelineEvidenceFiles(event);
    const key = `${event.projectId}:${event.id}`;
    const expanded = timelineExpandedEvidence.has(key);
    const panelId = `timeline-evidence-${escapeHtml(event.id)}`;

    return `
        <div class="timeline-item">
          <div class="timeline-date">
            ${timelineDateBlockHtml(
                event,
                personId
            )}
            ${event.editTarget ? `<button type="button" class="panel-action timeline-edit-fact" data-timeline-edit-fact="${escapeHtml(event.id)}" data-timeline-person="${escapeHtml(personId)}" aria-label="${escapeHtml(i18nT(event.type === 'childBirth' ? 'tree:inspector.editChildBirthFor' : 'tree:inspector.editFactFor', { name: personDisplayName(event.editTarget.personId) }))}" ${expanded ? '' : 'hidden'}>${icon.edit}${escapeHtml(peopleText('common.edit'))}</button>` : ''}
          </div>

          <div
            class="
              timeline-dot
              ${escapeHtml(
                    timelineEventColor(
                        event
                    )
                )}
            ">

            <span
              class="timeline-dot-icon"
              aria-hidden="true">
              ${timelineEventIcon(
                    event
                )}
            </span>
          </div>

          <div class="timeline-copy">
            <button class="timeline-evidence-toggle" type="button"
              data-timeline-evidence-toggle="${escapeHtml(event.id)}"
              data-event-project="${escapeHtml(event.projectId)}"
              aria-expanded="${expanded}" aria-controls="${panelId}">
              <strong data-user-content>${escapeHtml(timelineEventTitle(event, personId))}</strong>
              <span class="timeline-evidence-chevron" aria-hidden="true">${icon.chevron}</span>
            </button>

            <span data-user-content>
              ${String(
                    timelineEventDetail(
                        event,
                        personId
                    )
                || ''
                )}
            </span>

            ${files.length || sources.length ? `<span class="timeline-evidence-summary">${files.length ? escapeHtml(i18nT('tree:inspector.evidenceFilesCount', { count: files.length })) : ''}${files.length && sources.length ? ' · ' : ''}${sources.length ? escapeHtml(i18nT('tree:inspector.citationsCount', { count: sources.length })) : ''}</span>` : ''}
          </div>
            <div id="${panelId}" class="timeline-evidence" ${expanded ? '' : 'hidden'}>
              <div class="timeline-evidence-heading"><strong>${escapeHtml(i18nT('tree:inspector.evidenceFiles'))}</strong><button type="button" class="panel-action" data-event-add-file="${escapeHtml(event.id)}" data-event-project="${escapeHtml(event.projectId)}" data-event-person="${escapeHtml(personId)}">${icon.plus} ${escapeHtml(peopleText('relationships.addFile'))}</button></div>
              ${files.length ? files.map(file => `<div class="timeline-evidence-row"><span class="timeline-evidence-file-icon" aria-hidden="true">${icon.file}</span>${archiveCanViewFile(file) ? `<button type="button" class="text-action timeline-evidence-name" data-user-content data-event-open-file="${escapeHtml(file.id)}" title="${escapeHtml(file.name)}" aria-label="${escapeHtml(file.name)}">${escapeHtml(file.name)}</button>` : `<span class="timeline-evidence-name" data-user-content tabindex="0" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>`}<button type="button" class="relation-action-button" data-event-unlink-file="${escapeHtml(file.id)}" data-event-id="${escapeHtml(event.id)}" aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', { name: file.name }))}" title="${escapeHtml(i18nT('tree:inspector.unlinkFile'))}">${icon.close}</button></div>`).join('') : `<span class="timeline-evidence-empty">${escapeHtml(i18nT('tree:inspector.noFilesLinked'))}</span>`}
              <div class="timeline-evidence-heading"><strong>${escapeHtml(i18nT('tree:inspector.citations'))}</strong><button type="button" class="panel-action" data-event-manage-sources="${escapeHtml(event.id)}" data-event-source-project="${escapeHtml(event.projectId)}" data-event-person="${escapeHtml(personId)}">${icon.plus} ${escapeHtml(i18nT('tree:inspector.addSource'))}</button></div>
              ${sources.length ? sources.map(source => `<div class="timeline-evidence-row"><span class="timeline-evidence-file-icon" aria-hidden="true">${icon.archive}</span><span class="timeline-evidence-name" data-user-content tabindex="0" title="${escapeHtml(archiveSourceDisplayTitle(source))}">${escapeHtml(archiveSourceDisplayTitle(source))}</span><button type="button" class="relation-action-button" data-event-unlink-source="${escapeHtml(source.id)}" data-event-id="${escapeHtml(event.id)}" data-event-project="${escapeHtml(event.projectId)}" aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', { name: archiveSourceDisplayTitle(source) }))}" title="${escapeHtml(i18nT('tree:inspector.unlinkSource'))}">${icon.close}</button></div>`).join('') : `<span class="timeline-evidence-empty">${escapeHtml(i18nT('tree:inspector.noCitationsLinked'))}</span>`}
            </div>
        </div>
      `;
}

function bindTimelineSourceControls(
    root,
    {
        afterSave =
            null
    } = {}
)
{
    root?.querySelectorAll('[data-timeline-edit-fact]').forEach(button => button.addEventListener('click', () =>
    {
        const event = sampleData.events.find(item => item.id === button.dataset.timelineEditFact && item.projectId === currentProjectId());
        if (!event?.editTarget) return;
        const target = { ...event.editTarget, timelineEventId: event.id };
        if (target.kind === 'relationship') target.personId = button.dataset.timelinePerson;
        openTimelinePersonEditor(target);
    }));
    root?.querySelectorAll('[data-timeline-evidence-toggle]').forEach(button =>
        button.addEventListener('click', () => {
            const key = `${button.dataset.eventProject}:${button.dataset.timelineEvidenceToggle}`;
            const expanded = !timelineExpandedEvidence.has(key);
            if (expanded) timelineExpandedEvidence.add(key);
            else timelineExpandedEvidence.delete(key);
            button.setAttribute('aria-expanded', String(expanded));
            const panel = button.closest('.timeline-item')?.querySelector('.timeline-evidence');
            if (panel) panel.hidden = !expanded;
            const edit = button.closest('.timeline-item')?.querySelector('[data-timeline-edit-fact]');
            if (edit) edit.hidden = !expanded;
        }));
    root?.querySelectorAll('[data-event-add-file]').forEach(button =>
        button.addEventListener('click', () => {
            const eventId = button.dataset.eventAddFile;
            const projectId = button.dataset.eventProject;
            const event = sourceTargetRecord('event', eventId, projectId);
            if (!event) return showToast(i18nT('tree:inspector.eventUnavailable'));
            openConnectedFilesModal({ projectId, title: 'Add evidence file',
                subtitle: i18nT('tree:inspector.connectFilesToEvent', { event: timelineEventTitle(event, button.dataset.eventPerson) || peopleText('profile.event') }),
                existingFileIds: timelineEvidenceFiles(event).map(file => file.id),
                onSave: (ids, context) => archiveSetConnectionsAtomically(context.changes.decisions.flatMap(({ id, linked }) => linked
                    ? eventLinkWrites('file', id, { eventId, personIds: [button.dataset.eventPerson] })
                    : [{ ownerType: 'file', ownerId: id, entityType: 'event', entityId: eventId, shouldLink: false }])),
                afterSave } );
        }));
    root?.querySelectorAll('[data-event-open-file]').forEach(button =>
        button.addEventListener('click', () => openArchiveDocumentViewer(button.dataset.eventOpenFile)));
    root?.querySelectorAll('[data-event-unlink-file]').forEach(button =>
        button.addEventListener('click', () => {
            if (archiveSetConnection('file', button.dataset.eventUnlinkFile, 'event', button.dataset.eventId, false)) afterSave?.();
        }));
    root?.querySelectorAll('[data-event-unlink-source]').forEach(button =>
        button.addEventListener('click', () => {
            if (setSourceLink(button.dataset.eventUnlinkSource, 'event', button.dataset.eventId, false, { projectId: button.dataset.eventProject })) afterSave?.();
        }));
    root
        ?.querySelectorAll(
            '[data-event-manage-sources]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const eventId =
                        button.dataset
                            .eventManageSources;

                    const projectId =
                        button.dataset
                            .eventSourceProject
                  || currentProjectId();

                    const event =
                        sourceTargetRecord(
                            'event',
                            eventId,
                            projectId
                        );

                    if (!event)
                    {
                        showToast(
                            i18nT('tree:inspector.eventUnavailable')
                        );

                        return;
                    }

                    openSourcesForTargetModal({
                        targetType:
                  'event',

                        targetId:
                  event.id,

                        linkedPersonId:
                  button.dataset.eventPerson,

                        projectId,

                        title:
                  'Add sources',

                        subtitle:
                  `Connect existing sources to ${
                      event.title
                    || 'this event'
                  }.`,

                        afterSave
                    });
                }
            );
        });
}

