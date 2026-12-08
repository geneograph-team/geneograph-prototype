function renderPeoplePickerIdentity(person, name, dates, notice = '')
{
    return `${renderPersonAvatar(person, 'photo-people-result-avatar', { element: 'span' })}
        <span class="photo-people-result-copy"><strong data-user-content>${escapeHtml(name)}</strong><span data-user-content>${escapeHtml(dates)}</span>
        ${notice ? `<span>${escapeHtml(typeof t === 'function' ? t(notice) : notice)}</span>` : ''}</span>`;
}

function elpSharedLabel(value, fallbackKey = '')
{
    const map = {
        'Add people': 'shared:linkModals.addPeople',
        'Tag person': 'shared:linkModals.tagPerson',
        'Linked people': 'shared:linkModals.linkedPeople',
        'People to add': 'shared:linkModals.peopleToAdd',
        'Save people': 'shared:linkModals.savePeople',
        'Add events': 'shared:linkModals.addEvents',
        'this item': 'shared:linkModals.targets.thisItem',
        'this note': 'shared:linkModals.targets.thisNote',
        'this file': 'shared:linkModals.targets.thisFile',
        'all selected files': 'shared:linkModals.targets.allSelectedFiles'
    };
    if (value && Object.hasOwn(map, value)) return i18nT(map[value]);
    if (value) return typeof t === 'function' ? t(value) : String(value);
    return fallbackKey ? i18nT(fallbackKey) : '';
}

function openSinglePersonPicker(options)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled(state.activeModule)) return openSinglePersonPickerWithDiagnosticsBody(options);
    const trace = appPerf.currentDetailed(state.activeModule);
    if (!trace) return appPerf.run(state.activeModule, 'picker', () =>
        appPerf.measure(appPerf.currentDetailed(state.activeModule), 'markup', () => openSinglePersonPickerWithDiagnosticsBody(options)));
    const result = appPerf.measure(trace, 'markup', () => openSinglePersonPickerWithDiagnosticsBody(options));
    return result;
}

const SINGLE_PERSON_PICKER_PAGE_SIZE = 50;

function openSinglePersonPickerWithDiagnosticsBody({ parent, anchor, subtitle, candidates, onSelect })
{
    const dialog = document.createElement('dialog');
    dialog.className = 'modal photo-people-modal notes-people-modal single-person-picker';
    dialog.setAttribute('data-i18n-migrated', '');
    dialog.setAttribute('aria-labelledby', 'singlePersonPickerTitle');
    dialog.innerHTML = `<header class="modal-header"><div><h2 id="singlePersonPickerTitle">${escapeHtml(i18nT('shared:linkModals.selectPerson'))}</h2>
        <p data-user-content>${escapeHtml(subtitle)}</p></div><button type="button" class="close-button" data-single-person-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></header>
        <div class="photo-people-body"><div class="notes-person-search-column">
            <label class="field photo-people-search-field"><span class="search-input">${icon.search}
                <input type="search" aria-label="${escapeHtml(i18nT('shared:linkModals.searchByNameDatePlace'))}" autocomplete="off" placeholder="${escapeHtml(i18nT('shared:linkModals.searchByNameDatePlace'))}" autofocus></span></label>
            <section class="photo-people-results-panel"><div class="photo-people-results" data-single-person-results></div>
            <div class="single-person-pages" data-single-person-pages hidden>
              <button type="button" class="button secondary" data-single-person-page="-1">${escapeHtml(i18nT('shared:picker.previousPage'))}</button>
              <span data-single-person-count role="status"></span>
              <button type="button" class="button secondary" data-single-person-page="1">${escapeHtml(i18nT('shared:picker.nextPage'))}</button>
            </div></section>
        </div></div>
        <footer class="modal-footer"><button type="button" class="button secondary" data-single-person-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button type="button" class="button primary" data-single-person-select disabled>${escapeHtml(i18nT('shared:linkModals.selectPerson'))}</button></footer>`;

    const search = dialog.querySelector('input[type="search"]');
    const results = dialog.querySelector('[data-single-person-results]');
    const select = dialog.querySelector('[data-single-person-select]');
    let selected = '', page = 0;
    const ordered = candidates.filter(item => !item.unavailable).concat(candidates.filter(item => item.unavailable));
    let matches = ordered;
    const searchable = new Map();
    let language = state.language;
    const describe = item => item.describe ? { ...item, ...item.describe() } : item;
    const updateMatches = trace =>
    {
        if (language !== state.language)
        {
            language = state.language;
            searchable.clear();
        }
        const tokens = personSearchTokens(search.value);
        if (trace && tokens.length) appPerf.count(trace, 'recordsScanned', ordered.length);
        matches = tokens.length ? ordered.filter(item =>
        {
            if (!searchable.has(item))
            {
                const detail = item.searchFields ? item.searchFields() : describe(item);
                searchable.set(item, personSearchHaystack(detail.avatar, [detail.name, detail.dates, detail.searchText]));
            }
            return personSearchMatches(tokens, searchable.get(item));
        }) : ordered;
        if (trace) appPerf.count(trace, 'recordsMatched', matches.length);
        if (!matches.some(item => item.id === selected)) selected = '';
        page = 0;
    };
    const pages = dialog.querySelector('[data-single-person-pages]');
    const [previous, next] = pages.querySelectorAll('[data-single-person-page]');
    const render = () =>
    {
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
        const start = page * SINGLE_PERSON_PICKER_PAGE_SIZE;
        const visible = matches.slice(start, start + SINGLE_PERSON_PICKER_PAGE_SIZE).map(describe);
        if (trace)
        {
            appPerf.count(trace, 'recordsPrepared', visible.length);
            appPerf.count(trace, 'recordsRendered', visible.length);
        }
        select.disabled = !selected;
        previous.disabled = page === 0;
        next.disabled = start + visible.length >= matches.length;
        pages.hidden = matches.length <= SINGLE_PERSON_PICKER_PAGE_SIZE;
        pages.querySelector('[data-single-person-count]').textContent =
            `${start + 1}–${start + visible.length} / ${matches.length}`;
        results.innerHTML = visible.map(item => `<label class="photo-people-result" ${item.unavailable ? 'aria-disabled="true"' : ''}>
            ${renderPeoplePickerIdentity(item.avatar, item.name, item.dates, item.unavailable)}
            <input type="radio" name="single-person-choice" value="${escapeHtml(item.id)}" ${item.unavailable ? 'disabled' : ''} ${selected === item.id ? 'checked' : ''}
                aria-label="${escapeHtml(item.name)}">
        </label>`).join('') || `<p class="single-person-empty" role="status">${escapeHtml(i18nT('shared:linkModals.noPeopleMatchFilters'))}</p>`;
    };
    search.addEventListener('input', event =>
    {
        event.stopPropagation();
        const update = () =>
        {
            const trace = appPerf.currentDetailed(state.activeModule);
            appPerf.measure(trace, 'query', () => updateMatches(trace));
            appPerf.measure(trace, 'markup', render);
        };
        if (typeof appPerf !== 'undefined' && appPerf.enabled(state.activeModule))
            appPerf.run(state.activeModule, 'query', update);
        else { updateMatches(null); render(); }
    });
    for (const button of [previous, next])
    {
        button.addEventListener('click', () =>
        {
            page += Number(button.dataset.singlePersonPage);
            render();
            (button.disabled ? search : button).focus({ preventScroll: true });
        });
    }
    results.addEventListener('change', event =>
    {
        event.stopPropagation();
        selected = event.target.value;
        select.disabled = !selected;
    });
    dialog.addEventListener('click', event => event.stopPropagation());
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.querySelectorAll('[data-single-person-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
    select.addEventListener('click', () => { if (selected) dialog.close('select'); });
    dialog.addEventListener('close', () =>
    {
        dialog.remove();
        if (!parent.isConnected) return;
        anchor?.focus({ preventScroll: true });
        if (dialog.returnValue !== 'select' || !selected) return;
        if (typeof appPerf !== 'undefined' && appPerf.enabled(state.activeModule))
            appPerf.run(state.activeModule, 'selection', () => onSelect(selected));
        else onSelect(selected);
    }, { once: true });
    render();
    parent.append(dialog);
    dialog.showModal();
}

function openPeopleLinkModal(options)
{
    if (typeof appPerf !== 'undefined' && appPerf.enabled(state.activeModule))
        return appPerf.run(state.activeModule, 'picker', () => openPeopleLinkModalWithDiagnosticsBody(options));
    return openPeopleLinkModalWithDiagnosticsBody(options);
}

function openPeopleLinkModalWithDiagnosticsBody({
    projectId,
    title =
        'Add people',
    subtitle =
        '',
    initialPersonIds =
        [],
    /*
        Used by additive workflows such as Archive
        bulk linking. These People are linked to
        every selected owner and cannot be removed
        from this modal.
      */
    existingPersonIds =
        [],

    suggestedPersonIds =
        [],

    selectedHeading =
        'Linked people',

    imageArea =
        null,

    saveLabel =
        'Save people',

    onSave,
    afterSave =
        () =>
        {}
} = {})
{
    if (
        !projectId
        || typeof onSave
          !== 'function'
    )
    {
        return;
    }

    const initialSelectedIds =
        new Set(
            (
                initialPersonIds
            || []
            ).filter(personId =>
            {
                const person =
                    getPerson(
                        personId
                    );

                return (
                    person
              && !person.deleted
              && person.projectId
                === projectId
                );
            })
        );

    const existingPersonIdSet =
        new Set(
            (
                existingPersonIds
          || []
            ).filter(personId =>
            {
                const person =
                    getPerson(
                        personId
                    );

                return (
                    person
            && !person.deleted
            && person.projectId
              === projectId
                );
            })
        );

    const selectedIds =
        new Set(
            initialSelectedIds
        );

    const initialRegions = imageArea ? { ...(imageArea.regions || {}) } : null;
    const regions = imageArea ? { ...initialRegions } : null;
    let activeAreaPersonId = imageArea ? [...selectedIds][0] || null : null;

    const areaChanged = () => imageArea && JSON.stringify(
        Object.fromEntries([...selectedIds].map(id => [id, normalizeFaceRegion(regions[id])]).filter(([, region]) => region))
    ) !== JSON.stringify(
        Object.fromEntries([...selectedIds].map(id => [id, normalizeFaceRegion(initialRegions[id])]).filter(([, region]) => region))
    );

    let query = '';

    const personName =
        person =>
            personResourceDisplayName(
                person
            )
          || 'Unnamed person';

    const personSearchText = person => personSearchHaystack(person, [personName(person),
        albumPhotoPersonDates(person), getPlaceEventDisplay(person?.birth), getPlaceEventDisplay(person?.death)]);

    const selectionChanged =
        () =>
            initialSelectedIds.size
            !== selectedIds.size
          || [
              ...initialSelectedIds
          ].some(personId =>
              !selectedIds.has(
                  personId
              )
          );

    /*
        People appearing in photos already
        linked to this Note are suggested first.
      */
    const suggestedPersonIdSet =
        new Set(
            suggestedPersonIds
          || []
        );

    const getCandidates = () =>
    {
        const context = acquireProjectReadModel(projectId);
        const prepared = context.read('people:link-search', ['people', 'places', 'media'], id =>
        {
            const photos = new Map();
            for (const photo of getProjectPhotos(id))
            {
                for (const personId of new Set(photo.personIds || []))
                    photos.set(personId, (photos.get(personId) || 0) + 1);
            }
            return { photos, names: new Map(), search: new Map() };
        }, [state.language]);
        const people = projectPeopleIndex(context).eligible;
        const nameFor = person =>
        {
            if (!prepared.names.has(person.id)) prepared.names.set(person.id, personName(person));
            return prepared.names.get(person.id);
        };
        const tokens = personSearchTokens(query);
        const normalizedQuery = tokens.join(' ');

        const ranked =
            people
                .filter(person =>
                    !selectedIds.has(
                        person.id
                    )
                )
            /*
              Existing links stay out of the default
              suggestions, but remain discoverable through
              an explicit search.
            */
                .filter(person =>
                    !existingPersonIdSet.has(
                        person.id
                    )
              || Boolean(
                  normalizedQuery
              )
                )

                .filter(person =>
                {
                    if (!tokens.length) return true;
                    if (!prepared.search.has(person.id)) prepared.search.set(person.id, personSearchText(person));
                    return personSearchMatches(tokens, prepared.search.get(person.id));
                })
                .map(person =>
                {
                    let score = 0;
                    if (normalizedQuery)
                    {
                        const displayName = normalizePersonSearch(nameFor(person));
                        const nameParts = [person.names?.first, person.names?.middle, person.names?.last, person.names?.maiden]
                            .filter(Boolean).map(normalizePersonSearch);
                        if (
                            displayName
                    === normalizedQuery
                        )
                        {
                            score = 500;
                        }
                        else if (
                            displayName.startsWith(
                                normalizedQuery
                            )
                        )
                        {
                            score = 400;
                        }
                        else if (
                            nameParts.some(value =>
                                value.startsWith(
                                    normalizedQuery
                                )
                            )
                        )
                        {
                            score = 300;
                        }
                        else if (
                            displayName.includes(
                                normalizedQuery
                            )
                        )
                        {
                            score = 200;
                        }
                        else
                        {
                            score = 100;
                        }
                    }
                    else if (
                        suggestedPersonIdSet.has(
                            person.id
                        )
                    )
                    {
                        score += 1000;
                    }

                    score += Math.min(
                        prepared.photos.get(person.id) || 0,
                        50
                    );

                    return {
                        person,
                        score
                    };
                })
                .sort(
                    (
                        first,
                        second
                    ) =>
                        second.score
                  - first.score
                || nameFor(first.person).localeCompare(nameFor(second.person))
                );

        return {
            total:
            ranked.length,

            people:
            ranked
                .slice(0, 10)
                .map(item =>
                    item.person
                )
        };
    };

    const renderSelected = () =>
    {
        const people = [
            ...selectedIds
        ]
            .map(getPerson)
            .filter(person =>
                person
            && !person.deleted
            && person.projectId
              === projectId
            );

        if (!people.length)
        {
            return imageArea ? '' : `
          <div class="photo-people-selected-head">
            <strong>${escapeHtml(elpSharedLabel(selectedHeading, 'shared:linkModals.linkedPeople'))}</strong>
            <span>0</span>
          </div>
          <p class="notes-people-empty-selected">${escapeHtml(i18nT('shared:linkModals.noPeopleTagged'))}</p>`;
        }

        return `
          <div class="photo-people-selected-head">
            <strong>
              ${escapeHtml(
                    elpSharedLabel(selectedHeading, 'shared:linkModals.linkedPeople')
                )}
            </strong>

            <span>
              ${people.length}
            </span>
          </div>

          <div class="photo-people-selected-list">
            ${people
                .map(person =>
                {
                    const name =
                        personName(person);

                    const dates =
                        albumPhotoPersonDates(person)
                        || i18nT('shared:linkModals.datesUnknown');

                    return `
                  <button
                    class="photo-people-selected-chip"
                    type="button"
                    data-notes-people-remove="${escapeHtml(
                        person.id
                    )}"
                    aria-label="${escapeHtml(
                        i18nT('shared:linkModals.removeNamed', { name })
                    )}">

                    ${renderPersonAvatar(
                        person,
                        'photo-people-chip-avatar photo-people-result-avatar',
                        {
                            element:
                          'span'
                        }
                    )}

                    <span class="photo-people-result-copy">
                      <strong class="photo-people-selected-name" data-user-content>${escapeHtml(name)}</strong>
                      ${imageArea ? '' : `<span data-user-content>${escapeHtml(dates)}</span>`}
                    </span>

                    <span
                      class="photo-people-selected-remove"
                      aria-hidden="true">

                      ${icon.close}
                    </span>
                  </button>
                `;
                })
                .join('')}
          </div>
        `;
    };

    const renderResults =
        candidates =>
        {
            if (
                !candidates.people.length
            )
            {
                return `
              <div class="photo-people-empty">
                ${escapeHtml(
                    query.trim()
                        ? i18nT('shared:linkModals.noMatchingPeopleFound')
                        : i18nT('shared:linkModals.noAdditionalPeopleToSuggest')
                )}
              </div>
            `;
            }

            return candidates.people
                .map(person =>
                {
                    const name =
                        personName(
                            person
                        );

                    const alreadyLinked =
                        existingPersonIdSet.has(
                            person.id
                        );

                    const dates =
                        albumPhotoPersonDates(
                            person
                        )
                || i18nT('shared:linkModals.datesUnknown');

                    return `
                <label
                  class="
                    photo-people-result

                    ${
                        alreadyLinked
                            ? 'is-already-linked'
                            : ''
                    }
                  "
                  ${
                        alreadyLinked
                            ? `title="${escapeHtml(i18nT('shared:linkModals.alreadyLinkedAllFiles'))}"`
                            : ''
                    }>

                  ${renderPeoplePickerIdentity(person, name, dates)}

                  <input
                    type="checkbox"
                    value="${escapeHtml(
                        person.id
                    )}"
                    data-notes-people-choice
                    ${
                        alreadyLinked
                            ? 'checked disabled'
                            : ''
                    }
                    aria-label="${escapeHtml(
                        alreadyLinked
                            ? i18nT('shared:linkModals.personAlreadyLinked', { name })
                            : i18nT('shared:linkModals.addNamed', { name })
                    )}">
                </label>
              `;
                })
                .join('');
        };

    const selectedPanelMarkup = `<section
              class="photo-people-selected-panel"
              data-notes-people-selected-panel
              hidden>
            </section>`;

    openModal(`
        <div
          class="
            modal
            photo-people-modal
            notes-people-modal
            ${imageArea ? 'archive-person-area-modal' : ''}
          "
          data-i18n-migrated
          role="dialog"
          aria-modal="true"
          aria-labelledby="notesPeopleTitle">

          <div class="modal-header">
            <div>
              <h2 id="notesPeopleTitle">
                ${escapeHtml(
                    elpSharedLabel(title, 'shared:linkModals.addPeople')
                )}
              </h2>

              ${
                    subtitle
                        ? `
                    <p data-user-content>
                      ${escapeHtml(
                            subtitle
                        )}
                    </p>
                  `
                        : ''
                }
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">

              ${icon.close}
            </button>
          </div>

          <div class="photo-people-body">
            ${imageArea ? '<div class="archive-person-area-list">' : ''}
            ${imageArea ? '' : '<div class="notes-person-search-column">'}

            <div
              class="
                field
                photo-people-search-field
              ">

              <label for="notesPeopleSearch">
                ${escapeHtml(i18nT('shared:linkModals.findPeople'))}
              </label>

              <div class="search-input">
                ${icon.search}

                <input
                  id="notesPeopleSearch"
                  type="search"
                  data-notes-people-search
                  placeholder="${escapeHtml(i18nT('shared:linkModals.searchByNameDatePlaceBranch'))}"
                  autocomplete="off">
              </div>
            </div>

            ${imageArea ? selectedPanelMarkup : ''}

            <section class="photo-people-results-panel">
              <div
                class="photo-people-results"
                data-notes-people-choices>
              </div>
            </section>
            ${imageArea ? '' : '</div>'}
            ${imageArea ? '' : selectedPanelMarkup}
            ${imageArea ? '</div><section class="archive-person-area-workspace" data-archive-person-area-workspace></section>' : ''}
          </div>

          <div
            class="
              modal-footer
              photo-people-footer
            ">

            <span
              class="photo-people-selection-count"
              data-notes-people-selection-count
              aria-live="polite">
            </span>

            <div class="photo-people-footer-actions">

              <button
                class="button secondary"
                type="button"
                data-close>
                ${escapeHtml(i18nT('common:actions.cancel'))}
              </button>

              <button
                class="
                  button
                  primary
                  photo-people-save
                "
                type="button"
                data-notes-people-save
                disabled>
                  ${escapeHtml(
                        elpSharedLabel(saveLabel, 'shared:linkModals.savePeople')
                    )}
              </button>
            </div>
          </div>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.notes-people-modal'
        );

    if (!modal)
    {
        return;
    }

    const renderAreaWorkspace = () =>
    {
        if (!imageArea) return;
        if (!selectedIds.has(activeAreaPersonId)) activeAreaPersonId = [...selectedIds][0] || null;
        const workspace = modal.querySelector('[data-archive-person-area-workspace]');
        const activePerson = activeAreaPersonId ? getPerson(activeAreaPersonId) : null;
        const otherRegions = [...selectedIds]
            .filter(id => id !== activeAreaPersonId && regions[id])
            .map(id => ({ name: personName(getPerson(id)), region: regions[id] }));
        const areaInstructions = i18nT('shared:linkModals.imageAreaInstructions');
        workspace.innerHTML = `<div class="archive-person-area-heading">
            <strong>${escapeHtml(i18nT('shared:linkModals.markAreaInImage'))}</strong>
            ${activePerson ? `<button class="panel-action" type="button" data-archive-person-area-clear ${regions[activeAreaPersonId] ? '' : 'disabled'}>${escapeHtml(i18nT('shared:linkModals.clearArea'))}</button>` : ''}
          </div>
          ${activePerson ? `<label class="archive-person-area-choice"><span>${escapeHtml(i18nT('shared:linkModals.personLabel'))}</span>
            <span class="common-select-shell"><select class="common-select" data-archive-person-area-person data-user-content>${[...selectedIds].map(id => `<option value="${escapeHtml(id)}" ${id === activeAreaPersonId ? 'selected' : ''}>${escapeHtml(personName(getPerson(id)))}</option>`).join('')}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span></label>` : `<p>${escapeHtml(i18nT('shared:linkModals.choosePersonMarkArea'))}</p>`}
          <div class="archive-person-area-stage">${renderFaceRegionSelector(imageArea,
              activePerson ? regions[activeAreaPersonId] : null,
              activePerson ? i18nT('shared:linkModals.markedAreaFor', { name: personName(activePerson) }) : i18nT('shared:linkModals.archiveImage'), otherRegions,
              areaInstructions)}</div>
          <p class="archive-person-area-hint">${escapeHtml(i18nT('shared:linkModals.dragAreaHint'))}</p>`;
        if (activePerson) bindFaceRegionSelector(workspace,
            () => normalizeFaceRegion(regions[activeAreaPersonId]),
            region => {
                if (region) regions[activeAreaPersonId] = region;
                else delete regions[activeAreaPersonId];
                modal.querySelector('[data-notes-people-save]').disabled = !(selectionChanged() || areaChanged());
                workspace.querySelector('[data-archive-person-area-clear]').disabled = !region;
            }, areaInstructions);
    };

    const refresh = () =>
    {
        const selectedHtml =
            renderSelected();

        const selectedPanel =
            modal.querySelector(
                '[data-notes-people-selected-panel]'
            );

        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
        const candidates = trace ? appPerf.measure(trace, 'query', getCandidates) : getCandidates();
        if (trace)
        {
            appPerf.count(trace, 'recordsMatched', candidates.total);
            appPerf.count(trace, 'recordsRendered', candidates.people.length);
        }

        selectedPanel.hidden =
            imageArea && !selectedHtml;

        selectedPanel.innerHTML =
            selectedHtml;

        modal
            .querySelector(
                '[data-notes-people-choices]'
            )
            .innerHTML =
                renderResults(
                    candidates
                );

        modal
            .querySelector(
                '[data-notes-people-selection-count]'
            )
            .textContent =
                i18nT('shared:linkModals.peopleSelected', { count: selectedIds.size });

        modal
            .querySelector(
                '[data-notes-people-save]'
            )
            .disabled =
                !(selectionChanged() || areaChanged());

        renderAreaWorkspace();
    };

    modal
        .querySelector(
            '[data-notes-people-search]'
        )
        ?.addEventListener(
            'input',
            event =>
            {
                query =
                    event.currentTarget.value;

                refresh();
            }
        );

    modal.addEventListener(
        'change',
        event =>
        {
            if (event.target.matches('[data-archive-person-area-person]'))
            {
                activeAreaPersonId = event.target.value;
                renderAreaWorkspace();
                return;
            }
            const input =
                event.target.closest(
                    '[data-notes-people-choice]'
                );

            if (
                !input
            || input.disabled
            )
            {
                return;
            }

            const personId = input.value;
            const restoreKeyboardFocus = lastInteractionWasKeyboard;

            selectedIds.add(personId);

            if (imageArea) activeAreaPersonId = personId;

            refresh();

            if (restoreKeyboardFocus)
            {
                requestAnimationFrame(() =>
                {
                    [...modal.querySelectorAll('[data-notes-people-remove]')]
                        .find(button => button.dataset.notesPeopleRemove === personId)
                        ?.focus({ preventScroll: true });
                });
            }
        }
    );

    modal.addEventListener(
        'click',
        event =>
        {
            const remove =
                event.target.closest(
                    '[data-notes-people-remove]'
                );

            if (remove)
            {
                selectedIds.delete(
                    remove.dataset
                        .notesPeopleRemove
                );

                if (imageArea) delete regions[remove.dataset.notesPeopleRemove];

                refresh();
                return;
            }

            if (event.target.closest('[data-archive-person-area-clear]'))
            {
                delete regions[activeAreaPersonId];
                refresh();
                return;
            }

            if (
                event.target.closest(
                    '[data-notes-people-save]'
                )
            )
            {
                if (
                    !(selectionChanged() || areaChanged())
                )
                {
                    return;
                }

                const nextIds =
                    [
                        ...selectedIds
                    ];

                const apply = () =>
                {
                    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
                    const save = () => onSave(nextIds, imageArea
                        ? Object.fromEntries(nextIds.map(id => [id, normalizeFaceRegion(regions[id])]).filter(([, region]) => region))
                        : null);
                    const saved = trace ? appPerf.measure(trace, 'evidence', save) : save();
                    if (saved === false) return false;
                    closeModal();
                    if (trace) appPerf.measure(trace, 'dom', afterSave);
                    else afterSave();
                    return true;
                };
                const applied = typeof appPerf !== 'undefined' && appPerf.enabled(state.activeModule)
                    ? appPerf.run(state.activeModule, 'selection', apply) : apply();
                if (!applied) return;

                const added = [...selectedIds].filter(id =>
                    !initialSelectedIds.has(id) && !existingPersonIdSet.has(id)).length;
                const removed = [...initialSelectedIds].filter(id => !selectedIds.has(id)).length;
                const message = rpLinkChangeMessage('people', added, removed)
                    || (areaChanged() ? i18nT('shared:links.connectionsUpdated') : '');
                if (message) showToast(message, { translated: true });
            }
        }
    );

    refresh();

    if (!imageArea)
    {
        modal.querySelector('[data-notes-people-search]')?.focus({ preventScroll: true });
    }
}

function openNotesPeopleModal()
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }

    const suggestedPersonIds =
        getPhotosForNote(
            note.id,
            {
                projectId:
              note.projectId
            }
        ).flatMap(photo =>
            photo.personIds
          || []
        );

    openPeopleLinkModal({
        projectId:
          note.projectId,

        title:
          'Tag person',

        subtitle:
          note.title
              ? localizedDataFieldValue(note.title, note.projectId)
              : i18nT('shared:recordPicker.untitledNote'),

        initialPersonIds:
          note.linkedPersonIds
          || [],

        suggestedPersonIds,

        onSave:
          nextPersonIds =>
          {
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  showToast(
                      i18nT('shared:linkModals.noteUnavailable'),
                      { translated: true }
                  );

                  return false;
              }

              setNoteEntityLinks(
                  currentNote.id,
                  'person',
                  nextPersonIds,
                  {
                      projectId:
                  currentNote.projectId
                  }
              );

              return true;
          },

        afterSave:
          renderNotesPreservingInteraction,

    });
}

function openArchiveFilesPeopleModal(
    fileIds
)
{
    const files =
        archiveFilesForLinkAction(
            fileIds
        );

    if (!files.length)
    {
        return;
    }

    const ids =
        files.map(file =>
            file.id
        );

    const singleFile =
        files.length === 1
            ? files[0]
            : null;

    if (singleFile && archiveFileKind(singleFile) === 'img' && archiveCanViewFile(singleFile)) {
        openArchiveImagePeopleModal(singleFile.id, { mode: 'tag' });
        return;
    }

    const projectId =
        files[0].projectId
        || currentProjectId();

    const suggestedPersonIds =
        archiveUniqueIds(
            files.flatMap(file =>
                archiveFileSuggestedPersonIds(
                    file
                )
            )
        );

    const commonPersonIds =
        singleFile
            ? []
            : archiveCommonFileConnectionIds(
                files,
                'person'
            );

    const launchPicker = imageArea => openPeopleLinkModal({
        projectId,

        imageArea,

        title:
          singleFile ? 'Tag person' : 'Add people',

        subtitle:
          archiveBulkLinkSubtitle(
              files
          ),

        /*
          Preserve the right-panel single-file
          behavior. Bulk mode is additive only.
        */
        initialPersonIds:
          singleFile
              ? singleFile.linkedPersonIds
              || []
              : [],

        existingPersonIds:
          commonPersonIds,

        suggestedPersonIds,

        selectedHeading:
          singleFile
              ? 'Linked people'
              : 'People to add',

        saveLabel:
          singleFile
              ? 'Save people'
              : 'Add people',

        onSave:
          (nextPersonIds, nextRegions) =>
          {
              if (singleFile)
              {
                  const currentFile =
                      archiveFileById(
                          singleFile.id
                      );

                  if (!currentFile)
                  {
                      showToast(
                          i18nT('shared:linkModals.fileUnavailable'),
                          { translated: true }
                      );

                      return false;
                  }

                  const saved = setArchiveFileConnectionIds(
                      currentFile.id,
                      'person',
                      nextPersonIds
                  );
                  if (saved && nextRegions)
                  {
                      currentFile.personRegions = nextRegions;
                  }
                  return saved;
              }

              const result =
                  archiveCommitFileConnections({
                      fileIds:
                  ids,

                      entityType:
                  'person',

                      recordIds:
                  nextPersonIds
                  });

              if (!result.ok)
              {
                  showToast(
                      i18nT('shared:linkModals.noPeopleLinked'),
                      { translated: true }
                  );

                  return false;
              }

              return result;
          },

        afterSave:
          singleFile
              ? renderArchive
              : () =>
              {
                  finishArchiveBulkLinkAction(
                      ids
                  );
              },

    });

    const imageSource = singleFile && archiveFileKind(singleFile) === 'img'
        ? singleFile.previewUrl || singleFile.src : '';
    if (!imageSource)
    {
        launchPicker(null);
        return;
    }
    const image = new Image();
    image.onload = () => {
        if (archiveFileById(singleFile.id) !== singleFile || currentProjectId() !== projectId) return;
        launchPicker({ src: imageSource, width: image.naturalWidth,
            height: image.naturalHeight, regions: singleFile.personRegions || {} });
    };
    image.onerror = () => launchPicker(null);
    image.src = imageSource;
}

function openArchiveFilePeopleModal(
    fileId
)
{
    openArchiveFilesPeopleModal(
        [
            fileId
        ]
    );
}


function openNotesPhotosModal()
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }

    const noteTitle = note.title
        ? localizedDataFieldValue(note.title, note.projectId)
        : i18nT('shared:recordPicker.untitledNote');
    openPhotoLinkModal({
        projectId:
          note.projectId,

        title:
          i18nT('shared:linkModals.addPhotosToNote'),

        targetLabel: noteTitle,

        description:
          i18nT('shared:linkModals.photosNoteDescription', { title: noteTitle }),

        ownerLabel:
          i18nT('shared:linkModals.thisNoteOwner'),

        initiallyLinkedPhotoIds:
          getPhotosForNote(
              note.id,
              {
                  projectId:
                note.projectId
              }
          ).map(photo =>
              photo.id
          ),

        uploadDraftIdPrefix:
          'note-photo-upload-draft',

        uploadedPhotoIdPrefix:
          `photo-note-${note.id}`,

        onSave:
          (addedIds, context) =>
          {
              if (context?.changes)
              {
                  const current = getNote(note.id, { projectId: note.projectId, includeArchived: true });
                  return Boolean(current && setNotePhotoLinks(current.id,
                      rpApplyConnectionChanges(current.linkedPhotoIds || [], context), { projectId: current.projectId }));
              }
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  return false;
              }

              const nextIds =
                  archiveUniqueIds([
                      ...(
                          currentNote
                              .linkedPhotoIds
                  || []
                      ),

                      ...addedIds
                  ]);

              const savedNote =
                  setNotePhotoLinks(
                      currentNote.id,
                      nextIds,
                      {
                          projectId:
                    currentNote.projectId
                      }
                  );

              return Boolean(
                  savedNote
              )
            && addedIds.every(
                photoId =>
                    (
                        savedNote.linkedPhotoIds
                  || []
                    ).includes(
                        photoId
                    )
            );
          },

        afterSave:
          renderNotesPreservingInteraction,

    });
}


function openEventLinkModal({
    projectId,
    title =
        'Add events',
    subtitle =
        '',
    initiallyLinkedEventIds =
        [],
    primaryPersonIds =
        [],
    secondaryPersonIds =
        [],
    alreadyLinkedTarget =
        'this item',
    onSave,
    afterSave =
        () =>
        {},
    autoFocusSearch =
        true
} = {})
{
    if (
        !projectId
        || typeof onSave
          !== 'function'
    )
    {
        return;
    }

    const personName =
        person =>
            personResourceDisplayName(
                person
            )
          || formatPersonFullName(person)
          || i18nT('shared:linkModals.unnamedPerson');

    const normalizeSearch =
        value =>
            String(
                value || ''
            )
                .trim()
                .toLowerCase();

    const people =
        getPeople(
            projectId
        )
            .filter(person =>
                person?.id
            && !person.deleted
            && person.projectId
              === projectId
            )
            .slice();

    const peopleById =
        new Map(
            people.map(person => [
                person.id,
                person
            ])
        );

    /*
        Events without at least one valid
        Person owner are intentionally excluded.
      */
    const eventsById =
        new Map();

    const eventsByPersonId =
        new Map();

    noteEntityRecords(
        'event',
        projectId
    ).forEach(event =>
    {
        if (!event?.id)
        {
            return;
        }

        const ownerIds =
            placeInspectorEventOwnerIds(
                event
            ).filter(personId =>
                peopleById.has(
                    personId
                )
            );

        if (!ownerIds.length)
        {
            return;
        }

        eventsById.set(
            event.id,
            event
        );

        ownerIds.forEach(personId =>
        {
            if (
                !eventsByPersonId.has(
                    personId
                )
            )
            {
                eventsByPersonId.set(
                    personId,
                    []
                );
            }

            eventsByPersonId
                .get(personId)
                .push(event);
        });
    });

    eventsByPersonId.forEach(
        personEvents =>
        {
            personEvents.sort(
                (
                    first,
                    second
                ) =>
                    placeInspectorEventSortValue(
                        first
                    )
              - placeInspectorEventSortValue(
                  second
              )
              || placeInspectorEventLabel(
                  first
              ).localeCompare(
                  placeInspectorEventLabel(
                      second
                  )
              )
            );
        }
    );

    const initiallyLinkedIds =
        new Set(
            (
                initiallyLinkedEventIds
            || []
            ).filter(eventId =>
                eventsById.has(
                    eventId
                )
            )
        );

    /*
        Only newly selected Events are stored
        here. Existing links stay disabled.
      */
    const selectedIds =
        new Set();

    let query = '';
    let activePersonId = '';
    let mobilePane = 'people';

    const personEvents =
        personId =>
            eventsByPersonId.get(
                personId
            )
          || [];

    const personSearchText = person => personSearchHaystack(person, [personName(person),
        albumPhotoPersonDates(person), getPlaceEventDisplay(person?.birth), getPlaceEventDisplay(person?.death)]);

    const eventSearchText =
        (
            event,
            person
        ) =>
        {
            const presentation =
                placeInspectorEventPresentation(
                    event,
                    person.id
                );

            const relatedNames =
                placeInspectorEventRelatedPeople(
                    event,
                    person.id
                )
                    .map(
                        personName
                    )
                    .join(' ');

            return normalizeSearch([
                presentation.title,
                presentation.date,
                presentation.relationship,
                getPlaceEventDisplay(
                    event
                ),
                event?.title,
                event?.type,
                event?.typeLabel,
                event?.eventType,
                event?.description,
                event?.notes,
                event?.address,
                relatedNames
            ]
                .filter(Boolean)
                .join(' '));
        };

    const eventMatchesPersonSearch = (event, person, normalizedQuery, tokens) =>
        eventSearchText(event, person).includes(normalizedQuery)
        || placeInspectorEventRelatedPeople(event, person.id).some(related =>
            personSearchMatches(tokens, personSearchHaystack(related)));

    const primaryPersonIdSet =
        new Set(
            (
                primaryPersonIds
            || []
            ).filter(personId =>
                peopleById.has(
                    personId
                )
            )
        );

    const secondaryPersonIdSet =
        new Set(
            (
                secondaryPersonIds
            || []
            ).filter(personId =>
                peopleById.has(
                    personId
                )
            )
        );

    const linkedEventOwnerIds =
        new Set();

    initiallyLinkedIds.forEach(
        eventId =>
        {
            const event =
                eventsById.get(
                    eventId
                );

            placeInspectorEventOwnerIds(
                event
            ).forEach(personId =>
            {
                if (
                    peopleById.has(
                        personId
                    )
                )
                {
                    linkedEventOwnerIds.add(
                        personId
                    );
                }
            });
        }
    );

    const personPriority =
        personId =>
        {
            if (
                primaryPersonIdSet.has(
                    personId
                )
            )
            {
                return 0;
            }

            if (
                secondaryPersonIdSet.has(
                    personId
                )
            )
            {
                return 1;
            }

            if (
                linkedEventOwnerIds.has(
                    personId
                )
            )
            {
                return 2;
            }

            return 3;
        };

    const candidatePeople =
        () =>
        {
            const normalizedQuery =
                normalizeSearch(
                    query
                );

            const tokens = personSearchTokens(query);
            return people
                .map(person =>
                {
                    const allEvents =
                        personEvents(
                            person.id
                        );

                    const personText =
                        personSearchText(
                            person
                        );

                    const personMatched =
                        Boolean(
                            tokens.length && personSearchMatches(tokens, personText)
                        );

                    const matchingEvents =
                        normalizedQuery
                            ? allEvents.filter(
                                event =>
                                    eventMatchesPersonSearch(event, person, normalizedQuery, tokens)
                            )
                            : allEvents;

                    if (
                        normalizedQuery
                && !personMatched
                && !matchingEvents.length
                    )
                    {
                        return null;
                    }

                    const normalizedName =
                        normalizeSearch(
                            personName(person)
                        );

                    let matchRank = 0;

                    if (normalizedQuery)
                    {
                        if (
                            normalizedName
                    === normalizedQuery
                        )
                        {
                            matchRank = 0;
                        }
                        else if (
                            normalizedName.startsWith(
                                normalizedQuery
                            )
                        )
                        {
                            matchRank = 1;
                        }
                        else if (
                            personMatched
                        )
                        {
                            matchRank = 2;
                        }
                        else
                        {
                            /*
                    The query matched one or more
                    Events rather than the Person.
                  */
                            matchRank = 3;
                        }
                    }

                    return {
                        person,
                        allEvents,
                        matchingEvents,
                        personMatched,
                        matchRank,
                        priority:
                  personPriority(
                      person.id
                  )
                    };
                })
                .filter(Boolean)
                .sort(
                    (
                        first,
                        second
                    ) =>
                        first.matchRank
                  - second.matchRank
                || first.priority
                  - second.priority
                || personName(
                    first.person
                ).localeCompare(
                    personName(
                        second.person
                    )
                )
                );
        };

    const visibleEventsForPerson =
        person =>
        {
            const allEvents =
                personEvents(
                    person.id
                );

            const normalizedQuery =
                normalizeSearch(
                    query
                );

            const tokens = personSearchTokens(query);
            if (!tokens.length || personSearchMatches(tokens, personSearchText(person)))
            {
                return allEvents;
            }

            return allEvents.filter(
                event =>
                    eventMatchesPersonSearch(event, person, normalizedQuery, tokens)
            );
        };

    /*
        Automatically select a contextual Person,
        but do not select an arbitrary alphabetical
        Person when the Note has no context.
      */
    const preferredPersonIds = [
        ...primaryPersonIdSet,
        ...secondaryPersonIdSet,
        ...linkedEventOwnerIds
    ];

    activePersonId =
        preferredPersonIds.find(
            personId =>
                peopleById.has(
                    personId
                )
        )
        || '';

    if (activePersonId)
    {
        mobilePane =
            'events';
    }

    const renderPersonResults =
        candidates =>
        {
            if (!candidates.length)
            {
                return `
              <div class="notes-event-empty">
                <strong>
                  ${escapeHtml(i18nT(people.length ? 'shared:linkModals.noPeopleMatchSearch' : 'shared:linkModals.noPeopleInProjectYet'))}
                </strong>

                <span>
                  ${escapeHtml(i18nT(people.length ? 'shared:linkModals.tryAnotherEventSearch' : 'shared:linkModals.addPersonBeforeEvents'))}
                </span>

                ${people.length ? `<button
                  class="button secondary"
                  type="button"
                  data-notes-event-clear-search>
                  ${escapeHtml(i18nT('shared:linkModals.clearSearch'))}
                </button>` : ''}
              </div>
            `;
            }

            return candidates
                .map(candidate =>
                {
                    const person =
                        candidate.person;

                    const name =
                        personName(
                            person
                        );

                    const dates =
                        albumPhotoPersonDates(
                            person
                        )
                || i18nT('shared:linkModals.datesUnknown');

                    const eventCount =
                        candidate.personMatched
                || !normalizeSearch(
                    query
                )
                            ? candidate
                                .allEvents
                                .length
                            : candidate
                                .matchingEvents
                                .length;

                    const eventCountLabel =
                        normalizeSearch(
                            query
                        )
                && !candidate
                    .personMatched
                            ? i18nT('shared:linkModals.personMatchingEventCount', { count: eventCount })
                            : i18nT('shared:linkModals.personEventCount', { count: eventCount });

                    const active =
                        person.id
                  === activePersonId;

                    return `
                <button
                  class="
                    notes-event-person-result
                    ${
                        active
                            ? 'active'
                            : ''
                    }
                  "
                  type="button"
                  data-notes-event-person="${escapeHtml(
                        person.id
                    )}"
                  aria-pressed="${active}"
                  aria-label="${escapeHtml(i18nT('shared:linkModals.viewEventsFor', { name }))}">

                  ${renderPersonAvatar(
                        person,
                        'notes-event-person-avatar',
                        {
                            element:
                        'span'
                        }
                    )}

                  <span class="notes-event-person-copy">
                    <strong data-user-content>
                      ${escapeHtml(
                            name
                        )}
                    </strong>

                    <span data-user-content>
                      ${escapeHtml(
                            dates
                        )}
                    </span>

                    <span class="notes-event-person-count">
                      ${escapeHtml(
                            eventCountLabel
                        )}
                    </span>
                  </span>

                  <span
                    class="notes-event-person-chevron"
                    aria-hidden="true">
                    ${icon.chevron}
                  </span>
                </button>
              `;
                })
                .join('');
        };

    const renderEventRow =
        (
            event,
            person
        ) =>
        {
            const presentation =
                placeInspectorEventPresentation(
                    event,
                    person.id
                );

            const place =
                getPlaceEventDisplay(
                    event
                );

            const alreadyLinked =
                initiallyLinkedIds.has(
                    event.id
                );

            const selected =
                selectedIds.has(
                    event.id
                );

            const targetText = elpSharedLabel(alreadyLinkedTarget, 'shared:linkModals.targets.thisItem');
            const eventTitleText = event.title
                ? presentation.title
                : (typeof t === 'function' ? t(presentation.title) : presentation.title);
            const ariaLabel =
                alreadyLinked
                    ? i18nT('shared:linkModals.alreadyLinkedTo', { title: eventTitleText, target: targetText })
                    : i18nT(selected ? 'shared:linkModals.removeNamed' : 'shared:linkModals.addNamed', { name: eventTitleText });

            return `
            <label
              class="
                notes-event-result
                ${
                    alreadyLinked
                        ? 'is-complete'
                        : ''
                }
                ${
                    selected
                        ? 'is-selected'
                        : ''
                }
              ">

              <span
                class="notes-event-result-icon"
                aria-hidden="true">
                ${timelineEventIcon(
                    event
                )}
              </span>

              <span class="notes-event-result-copy">
                <strong ${event.title ? 'data-user-content' : ''}>
                  ${escapeHtml(
                        eventTitleText
                    )}
                </strong>

                <span class="notes-event-result-date">
                  ${escapeHtml(
                        presentation.date
                    || i18nT('shared:linkModals.dateUnknown')
                    )}
                </span>

                ${
                    place
                        ? `
                      <span data-user-content>
                        ${escapeHtml(
                            place
                        )}
                      </span>
                    `
                        : ''
                }

                ${
                    presentation
                        .relationship
                        ? `
                      <span class="notes-event-result-relationship" data-i18n-legacy>
                        ${escapeHtml(
                            presentation
                                .relationship
                        )}
                      </span>
                    `
                        : ''
                }
              </span>

              <span class="notes-event-result-end">
                ${
                    alreadyLinked
                        ? `
                      <span class="notes-event-already-added">
                        Already added
                      </span>
                    `
                        : ''
                }

                <input
                  type="checkbox"
                  value="${escapeHtml(
                        event.id
                    )}"
                  data-notes-event-choice
                  aria-label="${escapeHtml(
                        ariaLabel
                    )}"
                  ${
                        alreadyLinked
                    || selected
                            ? 'checked'
                            : ''
                    }
                  ${
                        alreadyLinked
                            ? 'disabled'
                            : ''
                    }>
              </span>
            </label>
          `;
        };

    const renderTimeline =
        person =>
        {
            if (!person)
            {
                return `
              <div class="notes-event-timeline-empty">
                <span
                  class="notes-event-timeline-empty-icon"
                  aria-hidden="true">
                  ${icon.calendar}
                </span>

                <strong>
                  ${escapeHtml(i18nT('shared:linkModals.selectPersonTitle'))}
                </strong>

                <span>
                  ${escapeHtml(i18nT('shared:linkModals.choosePersonViewEvents'))}
                </span>
              </div>
            `;
            }

            const name =
                personName(
                    person
                );

            const allEvents =
                personEvents(
                    person.id
                );

            const visibleEvents =
                visibleEventsForPerson(
                    person
                );

            const dates =
                albumPhotoPersonDates(
                    person
                )
            || i18nT('shared:linkModals.datesUnknown');

            const eventMeta =
                visibleEvents.length
              === allEvents.length
                    ? i18nT('shared:linkModals.recordedEventCount', { count: allEvents.length })
                    : i18nT('shared:linkModals.matchingOfRecordedEvents', { matched: visibleEvents.length, count: allEvents.length });

            return `
            <div class="notes-event-person-header">

              <button
                class="
                  button
                  secondary
                  compact
                  notes-event-back
                "
                type="button"
                data-notes-event-back>
                ${icon.chevron}
                ${escapeHtml(i18nT('shared:linkModals.peopleSection'))}
              </button>

              ${renderPersonAvatar(
                    person,
                    'notes-event-active-avatar',
                    {
                        element:
                    'span'
                    }
                )}

              <span class="notes-event-active-copy">
                <strong data-user-content>
                  ${escapeHtml(
                        name
                    )}
                </strong>

                <span data-user-content>
                  ${escapeHtml(
                        dates
                    )}
                </span>

                <span>
                  ${escapeHtml(
                        eventMeta
                    )}
                </span>
              </span>
            </div>

            <div class="notes-event-results">
              ${
                    visibleEvents.length
                        ? visibleEvents
                            .map(event =>
                                renderEventRow(
                                    event,
                                    person
                                )
                            )
                            .join('')
                        : `
                    <div class="notes-event-empty">
                      <strong>
                        ${escapeHtml(i18nT('shared:linkModals.noEventsRecordedFor', { name }))}
                      </strong>

                      <span>
                        ${escapeHtml(i18nT('shared:linkModals.noEventsCreateHint'))}
                      </span>
                    </div>
                  `
                }
            </div>
          `;
        };

    openModal(`
        <div
          class="
            modal
            notes-events-modal
            ${
                mobilePane
                === 'events'
                    ? 'is-showing-events'
                    : 'is-showing-people'
            }
          "
          data-i18n-migrated
          role="dialog"
          aria-modal="true"
          aria-labelledby="notesEventsTitle">

          <div class="modal-header">
            <div>
              <h2 id="notesEventsTitle">
                ${escapeHtml(
                    elpSharedLabel(title, 'shared:linkModals.addEvents')
                )}
              </h2>

              ${
                    subtitle
                        ? `
                    <p data-user-content>
                      ${escapeHtml(
                            subtitle
                        )}
                    </p>
                  `
                        : ''
                }
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('shared:linkModals.closeAddEventsDialog'))}">
              ${icon.close}
            </button>
          </div>

          <div class="notes-event-picker-body">

            <div class="notes-event-picker-grid">

              <section
                class="notes-event-person-pane"
                aria-label="${escapeHtml(i18nT('shared:linkModals.peopleSection'))}">

                <div
                  class="
                    field
                    notes-event-search-field
                  ">

                  <label for="notesEventPersonSearch">
                    ${escapeHtml(i18nT('shared:linkModals.findPerson'))}
                  </label>

                  <div class="search-input">
                    ${icon.search}

                    <input
                      id="notesEventPersonSearch"
                      type="search"
                      data-notes-event-search
                      placeholder="${escapeHtml(i18nT('shared:linkModals.searchEventPersonPlaceholder'))}"
                      autocomplete="off">
                  </div>
                </div>

                <div class="notes-event-person-results-head">
                  <strong
                    data-notes-event-person-title>
                    ${escapeHtml(i18nT('shared:linkModals.suggestedPeople'))}
                  </strong>

                  <span
                    data-notes-event-person-meta>
                  </span>
                </div>

                <div
                  class="notes-event-person-results"
                  data-notes-event-person-results>
                </div>
              </section>

              <section
                class="notes-event-timeline-pane"
                data-notes-event-timeline
                aria-label="${escapeHtml(i18nT('shared:linkModals.personEventsSection'))}">
              </section>
            </div>
          </div>

          <div
            class="
              modal-footer
              notes-event-picker-footer
            ">

            <span
              class="notes-event-selection-count"
              data-notes-event-count
              aria-live="polite">
              ${escapeHtml(i18nT('shared:linkModals.eventsSelected', { count: 0 }))}
            </span>

            <div class="notes-event-footer-actions">
              <button
                class="button secondary"
                type="button"
                data-close>
                ${escapeHtml(i18nT('common:actions.cancel'))}
              </button>

              <button
                class="button primary"
                type="button"
                data-notes-event-save
                disabled>
                ${escapeHtml(i18nT('shared:linkModals.addEvents'))}
              </button>
            </div>
          </div>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.notes-events-modal'
        );

    if (!modal)
    {
        return;
    }

    const searchInput =
        modal.querySelector(
            '[data-notes-event-search]'
        );

    const peopleTitle =
        modal.querySelector(
            '[data-notes-event-person-title]'
        );

    const peopleMeta =
        modal.querySelector(
            '[data-notes-event-person-meta]'
        );

    const peopleHost =
        modal.querySelector(
            '[data-notes-event-person-results]'
        );

    const timelineHost =
        modal.querySelector(
            '[data-notes-event-timeline]'
        );

    const countElement =
        modal.querySelector(
            '[data-notes-event-count]'
        );

    const saveButton =
        modal.querySelector(
            '[data-notes-event-save]'
        );

    const refreshPeople =
        candidates =>
        {
            peopleTitle.textContent =
                normalizeSearch(
                    query
                )
                    ? i18nT('shared:linkModals.searchResults')
                    : i18nT('shared:linkModals.suggestedPeople');

            peopleMeta.textContent =
                i18nT('shared:linkModals.peopleCount', { count: candidates.length });

            peopleHost.innerHTML =
                renderPersonResults(
                    candidates
                );
        };

    const refreshTimeline =
        () =>
        {
            const person =
                peopleById.get(
                    activePersonId
                )
            || null;

            timelineHost.innerHTML =
                renderTimeline(
                    person
                );
        };

    const refreshFooter =
        () =>
        {
            const count =
                selectedIds.size;

            countElement.textContent =
                i18nT('shared:linkModals.eventsSelected', { count });

            saveButton.disabled =
                count === 0;

            saveButton.textContent =
                count
                    ? i18nT('shared:linkModals.addEventsCount', { count })
                    : i18nT('shared:linkModals.addEvents');
        };

    const refresh = () =>
    {
        const candidates =
            candidatePeople();

        const candidateIds =
            new Set(
                candidates.map(
                    candidate =>
                        candidate.person.id
                )
            );

        if (
            activePersonId
          && !candidateIds.has(
              activePersonId
          )
        )
        {
            activePersonId =
                '';

            mobilePane =
                'people';
        }

        modal.classList.toggle(
            'is-showing-events',
            mobilePane
            === 'events'
        );

        modal.classList.toggle(
            'is-showing-people',
            mobilePane
            === 'people'
        );

        refreshPeople(
            candidates
        );

        refreshTimeline();
        refreshFooter();

        localizeUI(
            modal
        );
    };

    searchInput?.addEventListener(
        'input',
        event =>
        {
            query =
                event.currentTarget
                    .value;

            mobilePane =
                'people';

            refresh();
        }
    );

    modal.addEventListener(
        'change',
        event =>
        {
            const input =
                event.target.closest(
                    '[data-notes-event-choice]'
                );

            if (
                !input
            || input.disabled
            )
            {
                return;
            }

            const eventId =
                input.value;

            const choiceIndex = [
                ...modal.querySelectorAll(
                    '[data-notes-event-choice]'
                )
            ].indexOf(input);

            if (input.checked)
            {
                selectedIds.add(eventId);
            }
            else
            {
                selectedIds.delete(eventId);
            }

            refresh();

            restoreModalChoiceFocus({
                modal,
                selector:
              '[data-notes-event-choice]',
                value:
              eventId,
                index:
              choiceIndex,
                fallbackSelector:
              '[data-notes-event-search]'
            });
        }
    );

    modal.addEventListener(
        'click',
        event =>
        {
            const personButton =
                event.target.closest(
                    '[data-notes-event-person]'
                );

            if (personButton)
            {
                activePersonId =
                    personButton.dataset
                        .notesEventPerson;

                mobilePane =
                    'events';

                refresh();

                return;
            }

            if (
                event.target.closest(
                    '[data-notes-event-back]'
                )
            )
            {
                mobilePane =
                    'people';

                refresh();

                requestAnimationFrame(
                    () =>
                    {
                        searchInput?.focus({
                            preventScroll:
                    true
                        });
                    }
                );

                return;
            }

            if (
                event.target.closest(
                    '[data-notes-event-clear-search]'
                )
            )
            {
                query = '';

                if (searchInput)
                {
                    searchInput.value =
                        '';
                }

                refresh();

                searchInput?.focus({
                    preventScroll:
                true
                });

                return;
            }

            if (
                event.target.closest(
                    '[data-notes-event-save]'
                )
            )
            {
                if (!selectedIds.size)
                {
                    return;
                }
                const nextIds =
                    [
                        ...selectedIds
                    ];

                const saved =
                    onSave(
                        nextIds
                    );

                if (
                    saved === false
                )
                {
                    return;
                }

                closeModal();
                afterSave();

                const message = rpLinkedCountMessage('events', nextIds.length);
                if (message) showToast(message, { translated: true });
            }
        }
    );

    refresh();

    requestAnimationFrame(
        () =>
        {
            if (
                autoFocusSearch
                && (window.innerWidth > 720
                    || mobilePane === 'people')
            )
            {
                searchInput?.focus({
                    preventScroll: true
                });
            }
        }
    );
}

function openNotesEventsModal()
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }

    const secondaryPersonIds =
        getPhotosForNote(
            note.id,
            {
                projectId:
              note.projectId
            }
        )
            .flatMap(photo =>
                photo.personIds
            || []
            );

    openEventLinkModal({
        projectId:
          note.projectId,

        title:
          'Add events',

        subtitle:
          note.title
              ? localizedDataFieldValue(note.title, note.projectId)
              : i18nT('shared:recordPicker.untitledNote'),

        initiallyLinkedEventIds:
          note.linkedEventIds
          || [],

        primaryPersonIds:
          note.linkedPersonIds
          || [],

        secondaryPersonIds,

        alreadyLinkedTarget:
          'this note',

        onSave:
          selectedEventIds =>
          {
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  showToast(
                      i18nT('shared:linkModals.noteUnavailable'),
                      { translated: true }
                  );

                  return false;
              }

              const nextEventIds =
                  archiveUniqueIds([
                      ...(
                          currentNote.linkedEventIds
                  || []
                      ),

                      ...selectedEventIds
                  ]);

              setNoteEntityLinks(
                  currentNote.id,
                  'event',
                  nextEventIds,
                  {
                      projectId:
                  currentNote.projectId
                  }
              );

              return true;
          },

        afterSave:
          renderNotesPreservingInteraction,

    });
}

function openArchiveFilesEventsModal(
    fileIds
)
{
    const files =
        archiveFilesForLinkAction(
            fileIds
        );

    if (!files.length)
    {
        return;
    }

    const ids =
        files.map(file =>
            file.id
        );

    const singleFile =
        files.length === 1
            ? files[0]
            : null;

    const primaryPersonIds =
        archiveUniqueIds(
            files.flatMap(file =>
                file.linkedPersonIds
            || []
            )
        );

    const secondaryPersonIds =
        archiveUniqueIds(
            files.flatMap(file =>
                sourceIdsForTarget(
                    'file',
                    file.id,
                    file.projectId
                ).flatMap(sourceId =>
                    sourceTargetIds(
                        sourceId,
                        'person',
                        file.projectId
                    )
                )
            )
        );

    const initiallyLinkedEventIds =
        singleFile
            ? singleFile.linkedEventIds
            || []
            : archiveCommonFileConnectionIds(
                files,
                'event'
            );

    openEventLinkModal({
        projectId:
          files[0].projectId
          || currentProjectId(),

        autoFocusSearch:
          false,

        title:
          'Add events',

        subtitle:
          archiveBulkLinkSubtitle(
              files
          ),

        /*
          Events linked to all selected files are
          displayed as already linked. Events linked
          to only some files remain selectable.
        */
        initiallyLinkedEventIds,

        primaryPersonIds,

        secondaryPersonIds,

        alreadyLinkedTarget:
          singleFile
              ? 'this file'
              : 'all selected files',

        onSave:
          selectedEventIds =>
          {
              if (singleFile)
              {
                  const currentFile =
                      archiveFileById(
                          singleFile.id
                      );

                  if (!currentFile)
                  {
                      showToast(
                          i18nT('shared:linkModals.fileUnavailable'),
                          { translated: true }
                      );

                      return false;
                  }

                  return setArchiveFileConnectionIds(
                      currentFile.id,
                      'event',
                      [
                          ...(
                              currentFile.linkedEventIds
                    || []
                          ),

                          ...selectedEventIds
                      ]
                  );
              }
              const result =
                  archiveCommitFileConnections({
                      fileIds:
                  ids,

                      entityType:
                  'event',

                      recordIds:
                  selectedEventIds
                  });

              if (!result.ok)
              {
                  showToast(
                      i18nT('shared:linkModals.noEventsLinked'),
                      { translated: true }
                  );

                  return false;
              }

              return result;
          },

        afterSave:
          singleFile
              ? renderArchive
              : () =>
              {
                  finishArchiveBulkLinkAction(
                      ids
                  );
              },

    });
}

function openArchiveFileEventsModal(
    fileId
)
{
    openArchiveFilesEventsModal(
        [
            fileId
        ]
    );
}

function openNoteFilesModal(
    noteId =
        state.selectedNoteId
)
{
    const note =
        getNote(
            noteId,
            {
                includeArchived:
              true
            }
        );

    if (!note)
    {
        return;
    }

    const title =
        note.title
            ? localizedDataFieldValue(note.title, note.projectId)
            : i18nT('shared:recordPicker.untitledNote');

    openConnectedFilesModal({
        projectId:
          note.projectId
          || currentProjectId(),

        title:
          i18nT('shared:linkModals.addFiles'),

        subtitle:
          title,

        existingFileIds:
          note.linkedArchiveFileIds
          || [],

        onSave:
          (fileIds, context) =>
          {
              if (context?.changes)
              {
                  const current = getNote(note.id, { projectId: note.projectId, includeArchived: true });
                  return Boolean(current && setNoteEntityLinks(current.id, 'archiveFile',
                      rpApplyConnectionChanges(current.linkedArchiveFileIds || [], context), { projectId: current.projectId }));
              }
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  return {
                      ok:
                  false
                  };
              }

              const nextIds =
                  archiveUniqueIds([
                      ...(
                          currentNote
                              .linkedArchiveFileIds
                  || []
                      ),

                      ...fileIds
                  ]);

              setNoteEntityLinks(
                  currentNote.id,
                  'archiveFile',
                  nextIds,
                  {
                      projectId:
                  currentNote.projectId
                  }
              );

              const saved =
                  fileIds.every(fileId =>
                      (
                          currentNote
                              .linkedArchiveFileIds
                  || []
                      ).includes(
                          fileId
                      )
                  );

              return {
                  ok:
                saved,

                  changedCount:
                saved
                    ? fileIds.length
                    : 0
              };
          },

        afterSave:
          () =>
          {
              renderNotesPreservingInteraction();
          },


        autoFocusSearch:
          false
    });
}
