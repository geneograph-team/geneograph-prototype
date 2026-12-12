// Geneograph person dialog: form, linked board people and saves.

function renderGeneographPersonStatusField(status)
{
    return `<div class="field add-person-status-field"><label>${escapeHtml(i18nT('people:editor.livingStatus'))}</label><button class="add-person-status-button" type="button" id="geneoPersonStatusButton" aria-haspopup="listbox" aria-expanded="false"><span class="add-person-status-current"><span class="add-person-status-dot ${statusDotClass(status)}"></span><span id="geneoPersonStatusLabel">${escapeHtml(geneoLivingStatusLabel(status))}</span></span><span class="add-person-status-chevron" aria-hidden="true">${icon.chevron}</span></button><input type="hidden" id="geneoPersonLivingStatus" value="${escapeHtml(status)}"><div class="add-person-status-menu" id="geneoPersonStatusMenu" role="listbox" hidden>${['Living', 'Deceased', 'Unknown'].map(value => `<button class="add-person-status-option ${value === status ? 'active' : ''}" type="button" role="option" aria-selected="${value === status}" data-geneo-person-status="${value}"><span><span class="add-person-status-dot ${statusDotClass(value)}"></span>${escapeHtml(geneoLivingStatusLabel(value))}</span><span data-status-check>${value === status ? icon.check : ''}</span></button>`).join('')}</div></div>`;
}

// An untouched name field keeps the stored name behind a localized sample name.
function geneoPersonNameFieldValue(existing, segment, selector)
{
    const value = String(modalBackdrop.querySelector(selector)?.value ?? '');
    if (!existing) return value;
    return value.trim() === geneoPersonDisplayNames(existing)[segment]
        ? normalizeGeneographPersonNames(existing)[segment]
        : value;
}

function renderGeneographPersonModal(
    person = null,
    {
        relative = null,
        gender: initialGender
    } = {}
)
{
    const editing = Boolean(person);

    const displayNames = geneoPersonDisplayNames(person || {});

    const defaultGender = ['male', 'female', 'unknown'].includes(initialGender)
        ? initialGender
        : relative
            ? geneoRelativeDefaultGender(relative.type, relative.anchorNodeId)
            : 'male';

    const gender =
        ['male', 'female', 'unknown']
            .includes(person?.gender)
            ? person.gender
            : defaultGender;

    const anchorNode = relative ? getGeneographNode(relative.anchorNodeId) : null;
    const statusSuggested = !editing && anchorNode?.type === 'person'
        && suggestedRelativeLivingStatus(getGeneographPerson(anchorNode.personId)?.birth, geneoRelativeCategory(relative.type)) === 'Deceased';
    const status = person?.livingStatus || (statusSuggested ? 'Deceased' : 'Living');

    const relativeLabel =
        relative
            ? geneoRelativeLabel(
                relative.type
            )
            : '';

    const modalTitle =
        editing
            ? i18nT('people:editor.editPerson')
            : relative
                ? geneoText('relatives.addRelative', { relative: relativeLabel })
                : i18nT('people:editor.addPerson');

    const modalDescription =
        editing
            ? geneoText('personDialog.editDescription')
            : relative
                ? geneoText('personDialog.relativeDescription')
                : geneoText('personDialog.addDescription');
    const birth = person?.birth || { ...emptyGenealogyDate('Exact date'), placeId: null, placeText: '' };
    const death = person?.death || { ...emptyGenealogyDate('Exact date'), placeId: null, placeText: '' };
    return `<div class="modal add-person-modal geneo-person-modal" role="dialog" aria-modal="true" aria-labelledby="geneoPersonModalTitle">
        <div class="modal-header add-person-header">
          <div class="add-person-icon" aria-hidden="true">
            ${icon.people}
          </div>
          <div>
            <h2 id="geneoPersonModalTitle">${escapeHtml(modalTitle)}</h2>
            <p>${escapeHtml(modalDescription)}</p>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">
            ${icon.close}
          </button>
        </div>

        <form id="geneoPersonForm">
          <div class="modal-body add-person-grid geneo-person-grid ${editing ? 'is-editing' : ''}">
            <div class="form-grid geneo-person-form">
              <section>
                <h3 class="form-section-title">${escapeHtml(i18nT('people:editor.identity'))}</h3>
                <div class="two-col-form add-person-demographics">
                  <div class="field add-person-select-field">
                    <label for="geneoPersonGender">${escapeHtml(i18nT('people:common.gender'))}</label>
                    <select class="compact-select add-person-select" id="geneoPersonGender">
                      <option value="male" ${gender === 'male' ? 'selected' : ''}>${escapeHtml(i18nT('people:common.male'))}</option>
                      <option value="female" ${gender === 'female' ? 'selected' : ''}>${escapeHtml(i18nT('people:common.female'))}</option>
                      <option value="unknown" ${gender === 'unknown' ? 'selected' : ''}>${escapeHtml(i18nT('people:common.unknown'))}</option>
                    </select>
                    <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
                  </div>

                  ${renderGeneographPersonStatusField(status)}
                </div><div class="two-col-form add-person-name-fields">
                  <div class="field">
                    <label for="geneoPersonFirstName">${escapeHtml(i18nT('people:editor.firstName'))}</label>
                    <input id="geneoPersonFirstName" value="${escapeHtml(displayNames.first)}" placeholder="${escapeHtml(geneoText('personDialog.firstNamePlaceholder'))}" autofocus>
                  </div>

                  <div class="field">
                    <label for="geneoPersonMiddleName">${escapeHtml(i18nT('people:editor.middleNamePatronym'))}</label>
                    <input id="geneoPersonMiddleName" value="${escapeHtml(displayNames.middle)}" placeholder="${escapeHtml(geneoText('personDialog.middleNamePlaceholder'))}" title="${escapeHtml(geneoText('pickers.middleNameOrPatronymIfRecorded'))}">
                  </div>

                  <div class="field">
                    <label for="geneoPersonLastName">${escapeHtml(i18nT('people:editor.lastName'))}</label>
                    <input id="geneoPersonLastName" value="${escapeHtml(displayNames.last)}" placeholder="${escapeHtml(geneoText('personDialog.lastNamePlaceholder'))}">
                  </div>

                  <div class="field" data-geneo-maiden-name ${gender === 'female' ? '' : 'hidden'}>
                    <label for="geneoPersonMaidenName">${escapeHtml(i18nT('people:editor.maidenName'))}</label>
                    <input id="geneoPersonMaidenName" value="${escapeHtml(displayNames.maiden)}" placeholder="${escapeHtml(i18nT('people:editor.maidenNamePlaceholder'))}">
                  </div>
                </div>
              </section>

              <section>
                <h3 class="form-section-title">${escapeHtml(i18nT('people:editor.lifeEvents'))}</h3>
                <div class="add-person-life-grid">
                  <div class="add-person-life-event-block">
                    ${renderGenealogyDateField('geneoPersonBirth', i18nT('people:profile.birthDate'), birth, {
                        inputId: 'geneoPersonBirthDate',
                        typeId: 'geneoPersonBirthDateType',
                        placeholder: i18nT('people:facts.datePlaceholder'),
                        defaultDateType: 'Exact date',
                        className: 'genealogy-date-inline-range'
                    })}

                    ${renderPlaceCombobox({
                        id: 'geneoPersonBirthPlace',
                        label: i18nT('people:common.birthPlace'),
                        value: placeInputDisplayValue(birth.placeId, birth.placeText),
                        selectedPlaceId: birth.placeId || '',
                        showAddress: false,
                        placeholder: i18nT('people:facts.placeSearchPlaceholder'),
                        inputAttrs: `data-place-project-id="${escapeHtml(selectedGeneographBoard()?.projectId || currentProjectId())}"`
                    })}
                  </div>

                  <div class="add-person-life-event-block add-person-death-fields" data-geneo-death-fields ${status === 'Deceased' ? '' : 'hidden'}>
                    ${renderGenealogyDateField('geneoPersonDeath', i18nT('people:profile.deathDate'), death, {
                        inputId: 'geneoPersonDeathDate',
                        typeId: 'geneoPersonDeathDateType',
                        placeholder: i18nT('people:facts.datePlaceholder'),
                        defaultDateType: 'Exact date',
                        className: 'genealogy-date-inline-range'
                    })}

                    ${renderPlaceCombobox({
                        id: 'geneoPersonDeathPlace',
                        label: i18nT('people:common.deathPlace'),
                        value: placeInputDisplayValue(death.placeId, death.placeText),
                        selectedPlaceId: death.placeId || '',
                        showAddress: false,
                        placeholder: i18nT('people:facts.placeSearchPlaceholder'),
                        inputAttrs: `data-place-project-id="${escapeHtml(selectedGeneographBoard()?.projectId || currentProjectId())}"`
                    })}
                  </div>
                </div>
              </section>
            </div>

            ${editing ? '' : `
              <aside class="geneo-person-match-rail">
                ${renderGeneographPersonPossibleMatchesCard({ relative }, { initial: true })}
              </aside>
            `}
            ${!editing ? renderGeneoRelativeConfiguration(relative) : ''}
          </div>

          <div class="modal-footer add-person-footer">
            <div class="add-person-footer-left">${!editing && relative && ['child', 'sibling'].includes(geneoRelativeCategory(relative.type)) ? `<label class="checkbox-row"><input type="checkbox" id="geneoPersonAddAnother">${escapeHtml(geneoText('pickers.createAndAddAnother'))}</label>` : ''}</div>
            <div class="add-person-footer-actions">
              <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
              <button class="button primary" type="submit">
                ${
                    editing
                        ? i18nT('people:editor.saveChanges')
                        : relative
                            ? escapeHtml(geneoText('relatives.addRelative', { relative: relativeLabel }))
                            : i18nT('people:editor.addPerson')
                }
              </button>
            </div>
          </div>
        </form>
      </div>`;
}

function updateGeneographPersonModalConditionalFields({ clearDeath = false } = {})
{
    const gender = modalBackdrop.querySelector('#geneoPersonGender')?.value || 'unknown';
    const status = modalBackdrop.querySelector('#geneoPersonLivingStatus')?.value || 'Living';
    const deathFields = modalBackdrop.querySelector('[data-geneo-death-fields]');
    const maiden = modalBackdrop.querySelector('[data-geneo-maiden-name]');
    if (maiden) maiden.hidden = gender !== 'female';
    if (deathFields) deathFields.hidden = status !== 'Deceased';
    if (clearDeath && status !== 'Deceased')
    {
        applyGenealogyDateToField('geneoPersonDeath', emptyGenealogyDate('Exact date'));
        const input = modalBackdrop.querySelector('#geneoPersonDeathPlace');
        if (input)
        {
            input.value = ''; input.dataset.placeId = '';
        }
    }
}

function geneoBoardRepresentationForTreePerson(
    treePersonId,
    diagram = selectedGeneographDiagram()
)
{
    if (!diagram || !treePersonId)
    {
        return {
            person: null,
            node: null
        };
    }

    const person =
        diagram.people.find(item =>
            item.treePersonId === treePersonId
        ) || null;

    const node =
        person
            ? diagram.nodes.find(item =>
                item.type === 'person'
              && item.personId === person.id
            ) || null
            : null;

    return {
        person,
        node
    };
}

function createGeneographLinkedBoardPerson(
    treePerson,
    projectId
)
{
    const gender =
        String(
            treePerson?.gender || ''
        ).toLowerCase();

    const recordedDeath =
        geneoPersonHasRecordedDeath(
            treePerson
        );

    const livingStatus =
        [
            'Living',
            'Deceased',
            'Unknown'
        ].includes(
            treePerson?.livingStatus
        )
            ? treePerson.livingStatus
            : recordedDeath
                ? 'Deceased'
                : 'Living';

    return {
        id:
          createRuntimeId(
              'geneo-person'
          ),
        treePersonId:
          treePerson.id,
        syncState: 'linked',
        ...(isUnnamedFatherPlaceholder(treePerson) ? { placeholderRole: 'father' } : {}),
        names:
          normalizeGeneographPersonNames(
              treePerson
          ),
        gender:
          [
              'male',
              'female',
              'unknown'
          ].includes(gender)
              ? gender
              : 'unknown',
        livingStatus,
        birth:
          normalizeGeneographPersonVital(
              treePerson.birth,
              projectId
          ),
        death:
          livingStatus === 'Deceased'
              ? normalizeGeneographPersonVital(
                  treePerson.death,
                  projectId
              )
              : {
                  ...emptyGenealogyDate(
                      'Exact date'
                  ),
                  placeId: null,
                  placeText: ''
              },
        photoId: null,
        photoCrop: null,
        photoRegion: null
    };
}

function createGeneographPersonNodeForBoardPerson(
    boardPerson,
    {
        relative = null,
        position = null,
        deferPush = false,
        diagram = null
    } = {}
)
{
    const targetDiagram =
        diagram || selectedGeneographDiagram();

    if (!targetDiagram || !boardPerson)
    {
        return null;
    }

    const anchorNode =
        relative?.anchorNodeId
            ? getGeneographNode(
                relative.anchorNodeId
            )
            : null;

    const defaults =
        geneoNodeDefaults('person');

    const personCard =
        geneoEmptyPersonCardOverrides(
            false,
            'manual'
        );

    const draftNode = {
        type: 'person',
        personId: boardPerson.id,
        width: defaults.width,
        height: defaults.height,
        personCard
    };

    const reference =
        geneoPersonCardReferenceSize(
            draftNode,
            targetDiagram
        );

    const standardCard =
        geneoPersonCardEffectiveSettings(
            draftNode,
            targetDiagram
        ).style === 'details';

    const placement =
        position && Number.isFinite(position.x) && Number.isFinite(position.y)
            ? {
                x: position.x,
                y: position.y,
                parentPanelId:
                  position.parentPanelId
                  || null
            }
            : anchorNode && relative
                ? geneoRelativeNodePlacement(
                    anchorNode,
                    relative.type,
                    reference.width,
                    reference.height
                )
                : {
                    ...nextGeneoObjectPosition(
                        reference.width,
                        reference.height
                    ),
                    parentPanelId: null
                };

    const node = {
        id:
          createRuntimeId(
              'geneo-node'
          ),
        type: 'person',
        personId: boardPerson.id,
        x: placement.x,
        y: placement.y,
        width: reference.width,
        height: reference.height,
        parentPanelId:
          placement.parentPanelId
          || null,
        order:
          Math.max(
              0,
              ...targetDiagram.nodes.map(item =>
                  item.order || 0
              )
          ) + 1,
        visible: true,
        locked: false,
        personCard,
        appearance: {
            ...defaults.appearance,
            paintOverrides: {
                ...defaults.appearance.paintOverrides,
                stroke: false
            },
            fill: {
                color: '#173029',
                opacity: 100,
                enabled: true
            },
            stroke: {
                color: '#62D99A',
                opacity: 100,
                enabled: !standardCard
            },
            strokeWidth: 2
        }
    };

    if (!deferPush) targetDiagram.nodes.push(node);
    return node;
}

function geneoRelativeConnectionEndpoints(
    anchorNode,
    relativeNode,
    relativeType
)
{
    const category =
        geneoRelativeCategory(
            relativeType
        );

    if (category === 'parent')
    {
        return {
            source: {
                nodeId: relativeNode.id,
                port: 'bottom'
            },
            target: {
                nodeId: anchorNode.id,
                port: 'top'
            }
        };
    }

    if (category === 'child')
    {
        return {
            source: {
                nodeId: anchorNode.id,
                port: 'bottom'
            },
            target: {
                nodeId: relativeNode.id,
                port: 'top'
            }
        };
    }

    if (category === 'sibling')
    {
        return {
            source: {
                nodeId: anchorNode.id,
                port: 'top'
            },
            target: {
                nodeId: relativeNode.id,
                port: 'top'
            }
        };
    }

    const relativeIsRight =
        relativeNode.x >= anchorNode.x;

    return {
        source: {
            nodeId: anchorNode.id,
            port:
            relativeIsRight
                ? 'right'
                : 'left'
        },
        target: {
            nodeId: relativeNode.id,
            port:
            relativeIsRight
                ? 'left'
                : 'right'
        }
    };
}

function geneoPersonFormTransaction(action)
{
    const board = selectedGeneographBoard();
    const snapshot = board ? JSON.stringify(board.diagram) : null;
    const undo = [...geneoHistoryRuntime.undo];
    const redo = [...geneoHistoryRuntime.redo];
    try { return action(); }
    catch (error)
    {
        if (board && snapshot) geneoReplaceBoardDiagram(board, JSON.parse(snapshot));
        geneoHistoryRuntime.undo = undo;
        geneoHistoryRuntime.redo = redo;
        console.error('GeneoGraph board person transaction failed:', error);
        geneoToast('pickers.thePersonCouldNotBeAdded');
        return false;
    }
}

function commitGeneographPersonPossibleMatch(options = {})
{
    return geneoPersonFormTransaction(() => commitGeneographPersonPossibleMatchDraft(options));
}

function commitGeneographPersonPossibleMatchDraft(
    options = {}
)
{
    const treePerson =
        getPerson(
            geneoPersonPossibleMatchState
                .selectedPersonId
        );

    const board =
        selectedGeneographBoard();

    const diagram =
        selectedGeneographDiagram();

    if (
        !treePerson
        || !board
        || !diagram
        || treePerson.projectId
          !== board.projectId
        || treePerson.deleted
        || !findGeneographPersonPossibleMatches(options, { fresh: true })
            .some(item => item.personId === treePerson.id)
    )
    {
        showToast(
            i18nT('people:editor.selectPossibleMatchFirst')
        );
        return;
    }

    const relative =
        options.relative || null;

    const anchorNode =
        relative?.anchorNodeId
            ? getGeneographNode(
                relative.anchorNodeId
            )
            : null;

    if (
        relative
        && anchorNode?.type !== 'person'
    )
    {
        geneoToast('personDialog.anchorUnavailable');
        return;
    }

    let {
        person: boardPerson,
        node
    } = geneoBoardRepresentationForTreePerson(
        treePerson.id
    );

    const connectionRelative = relative ? { ...relative, existingPersonId: boardPerson?.id || '' } : null;
    if (relative && geneoRelativeCategory(relative.type) === 'sibling'
        && geneoRelativeFamilyChoices(connectionRelative).some(choice => choice.attachAnchor)
        && !geneoRelativeFamilyChoices(connectionRelative).some(choice => choice.value === modalBackdrop.querySelector('#geneoRelativeFamily')?.value))
    {
        const section = modalBackdrop.querySelector('[data-geneo-relative-config]');
        if (section)
        {
            section.outerHTML = renderGeneoRelativeConfiguration(connectionRelative);
            modalBackdrop.querySelector('[data-geneo-relative-config]').open = true;
            modalBackdrop.querySelector('#geneoRelativeFamily')?.focus();
        }
        return;
    }
    const relativeConfiguration = collectGeneoRelativeConfiguration(connectionRelative);
    const proposedPerson = boardPerson || createGeneographLinkedBoardPerson(treePerson, board.projectId);
    if (!relativeConfiguration || !geneoValidateRelativeConfiguration(relative, relativeConfiguration, proposedPerson)) return;

    if (relative && node)
    {
        const endpoints =
            geneoRelativeConnectionEndpoints(
                anchorNode,
                node,
                relative.type
            );

        const validation =
            canCreateGeneographConnection(
                endpoints.source,
                endpoints.target
            );

        if (!validation.valid)
        {
            showToast(
                validation.reason
            || geneoText('connect.reasons.cannotCreate')
            );
            return;
        }
    }

    const creatingPerson =
        !boardPerson;

    const creatingNode =
        !node;

    const connecting =
        Boolean(relative);

    const mutating =
        creatingPerson
        || creatingNode
        || connecting;

    if (mutating)
    {
        geneoPushHistory();
    }

    if (!boardPerson)
    {
        boardPerson =
            createGeneographLinkedBoardPerson(
                treePerson,
                board.projectId
            );

        diagram.people.push(
            boardPerson
        );
    }

    if (!node)
    {
        node =
            createGeneographPersonNodeForBoardPerson(
                boardPerson,
                {
                    relative
                }
            );
    }

    if (!node) return;

    if (relative)
    {
        connectGeneographCreatedRelative(
            anchorNode,
            node,
            relative.type,
            relativeConfiguration
        );
    }

    selectGeneographNode(
        node.id
    );

    if (mutating)
    {
        touchGeneographBoard();
    }

    closeModal();

    if (
        !mutating
        && node
    )
    {
        renderGeneographEditorPreserveCenter(
            geneoNodeCenter(node)
        );
    }
    else
    {
        renderGeneographEditorPreserveScroll();
    }

    requestAnimationFrame(() =>
    {
        main
            .querySelector(
                `[data-geneo-node="${CSS.escape(node.id)}"]`
            )
            ?.focus({
                preventScroll: true
            });
    });

    const name =
        connectPersonName(
            treePerson
        );

    if (relative)
    {
        showToast(
            connectedRelativeToast(name, relative.type)
        );
        return;
    }

    geneoToast(
        creatingNode ? 'pickers.personAddedToBoard' : 'pickers.personAlreadyOnBoard',
        { name }
    );
}

function saveGeneographPersonModal(
    personId = '',
    options = {}
)
{
    return geneoPersonFormTransaction(() => saveGeneographPersonModalDraft(personId, options));
}

// The person dialog edits only the sync review facts. A save that changes none
// of them writes nothing. A changed vital keeps the fields the dialog does not
// edit (address, cause), and a place-only change keeps the stored date text.
function geneoPersonFormCandidate(existing, values)
{
    return { ...values,
        birth: { ...existing.birth, ...values.birth },
        death: { ...existing.death, ...values.death } };
}

function geneoPersonFormChangedFacts(existing, values)
{
    const candidate = geneoPersonFormCandidate(existing, values);
    return GENEO_REVIEW_FACTS.map(([key]) => key)
        .filter(key => !geneoReviewFactEquals(key, geneoReviewFact(existing, key), geneoReviewFact(candidate, key)));
}

function geneoApplyPersonFormValues(existing, values)
{
    const changed = new Set(geneoPersonFormChangedFacts(existing, values));
    const candidate = geneoPersonFormCandidate(existing, values);
    existing.names = values.names;
    clearGeneoBoardPlaceholderRole(existing);
    existing.gender = values.gender;
    existing.livingStatus = values.livingStatus;
    for (const vital of ['birth', 'death'])
    {
        if (changed.has(vital + '.date')) existing[vital] = candidate[vital];
        else if (changed.has(vital + '.place'))
            existing[vital] = { ...existing[vital], placeId: values[vital].placeId, placeText: values[vital].placeText };
    }
    return changed.size > 0;
}

function saveGeneographPersonModalDraft(
    personId = '',
    {
        relative = null
    } = {}
)
{
    const existing =
        personId
            ? getGeneographPerson(personId)
            : null;

    const anchorNode =
        relative?.anchorNodeId
            ? getGeneographNode(
                relative.anchorNodeId
            )
            : null;

    if (
        relative
        && anchorNode?.type !== 'person'
    )
    {
        geneoToast('personDialog.anchorUnavailable');

        closeModal();
        return;
    }

    const birthDate =
        collectGenealogyDateField(
            'geneoPersonBirth'
        );

    const status =
        modalBackdrop
            .querySelector(
                '#geneoPersonLivingStatus'
            )?.value
        || 'Living';

    const deathDate =
        status === 'Deceased'
            ? collectGenealogyDateField(
                'geneoPersonDeath'
            )
            : emptyGenealogyDate(
                'Exact date'
            );

    if (!birthDate || !deathDate)
    {
        modalBackdrop
            .querySelector(
                '.genealogy-date-field.has-error input'
            )
            ?.focus({
                preventScroll: true
            });

        return;
    }

    if (status === 'Deceased' && genealogyDateDefinitelyAfter(birthDate, deathDate))
    {
        geneoToast('pickers.theDeathDateIsEarlierThan');
        return;
    }

    const projectId =
        selectedGeneographBoard()
            ?.projectId
        || currentProjectId();

    const birthPlace =
        geneoResolveBoardPersonPlace(
            readPlaceInputValue(
                '#geneoPersonBirthPlace',
                modalBackdrop
            ),
            existing?.birth?.placeId || ''
        );

    const deathPlace =
        status === 'Deceased'
            ? geneoResolveBoardPersonPlace(
                readPlaceInputValue(
                    '#geneoPersonDeathPlace',
                    modalBackdrop
                ),
                existing?.death?.placeId || ''
            )
            : {
                placeId: null,
                placeText: ''
            };

    const gender =
        modalBackdrop
            .querySelector(
                '#geneoPersonGender'
            )?.value
        || 'unknown';

    const enteredFirstName =
        geneoPersonNameFieldValue(existing, 'first', '#geneoPersonFirstName').trim();

    const values = {
        names: {
            // Blank stays blank; cards show unknownPersonName in the current language.
            first: enteredFirstName,

            middle:
            geneoPersonNameFieldValue(existing, 'middle', '#geneoPersonMiddleName').trim(),

            last:
            geneoPersonNameFieldValue(existing, 'last', '#geneoPersonLastName').trim(),

            maiden:
            gender === 'female'
                ? geneoPersonNameFieldValue(existing, 'maiden', '#geneoPersonMaidenName').trim()
                : ''
        },

        gender,
        livingStatus: status,

        birth:
          normalizeGeneographPersonVital(
              {
                  ...birthDate,
                  placeId:
                birthPlace.placeId || null,
                  placeText:
                birthPlace.placeId && birthPlace.placeId === existing?.birth?.placeId
                    ? existing.birth.placeText || '' : birthPlace.placeText || ''
              },
              projectId
          ),

        death:
          status === 'Deceased'
              ? normalizeGeneographPersonVital(
                  {
                      ...deathDate,
                      placeId:
                    deathPlace.placeId
                    || null,
                      placeText:
                    deathPlace.placeId && deathPlace.placeId === existing?.death?.placeId
                        ? existing.death.placeText || '' : deathPlace.placeText || ''
                  },
                  projectId
              )
              : normalizeGeneographPersonVital(existing?.death, projectId)
    };

    const diagram =
        selectedGeneographDiagram();

    if (!diagram || !projectId) return;

    const relativeConfiguration = collectGeneoRelativeConfiguration(relative);
    if (!relativeConfiguration || !geneoValidateRelativeConfiguration(relative, relativeConfiguration, existing || { id: '__new-relative', ...values })) return;
    const addAnother = Boolean(modalBackdrop.querySelector('#geneoPersonAddAnother')?.checked);

    if (existing && !geneoPersonFormChangedFacts(existing, values).length)
    {
        closeModal();
        return;
    }

    geneoPushHistory();

    let createdNode = null;

    if (existing)
    {
        geneoApplyPersonFormValues(existing, values);

        if (existing.treePersonId)
        {
            existing.syncState = 'modified';
        }
        diagram.nodes
            .filter(
                node =>
                    node.type === 'person'
              && node.personId
                === existing.id
            )
            .forEach(
                node =>
                    ensureGeneographPersonCardSize(
                        node,
                        diagram
                    )
            );
    }
    else
    {
        const defaults =
            geneoNodeDefaults('person');

        const person = {
            id:
          createRuntimeId(
              'geneo-person'
          ),

            treePersonId: null,
            syncState: 'local',

            ...values,

            photoId: null,
            photoCrop: null,
            photoRegion: null
        };

        diagram.people.push(person);

        const personCard =
            geneoEmptyPersonCardOverrides(
                false,
                'manual'
            );

        const draftNode = {
            type: 'person',
            personId: person.id,
            width:
          defaults.width,
            height:
          defaults.height,
            personCard
        };

        const reference =
            geneoPersonCardReferenceSize(
                draftNode,
                diagram
            );

        const standardCard =
            geneoPersonCardEffectiveSettings(
                draftNode,
                diagram
            ).style === 'details';

        draftNode.width =
            reference.width;

        draftNode.height =
            reference.height;

        const initialWidth =
            draftNode.width;

        const initialHeight =
            draftNode.height;

        const placement =
            anchorNode && relative
                ? geneoRelativeNodePlacement(
                    anchorNode,
                    relative.type,
                    initialWidth,
                    initialHeight
                )
                : {
                    ...nextGeneoObjectPosition(
                        initialWidth,
                        initialHeight
                    ),

                    parentPanelId: null
                };

        createdNode = {
            id:
          createRuntimeId(
              'geneo-node'
          ),

            type: 'person',
            personId: person.id,

            x: placement.x,
            y: placement.y,

            width:
          initialWidth,

            height:
          initialHeight,

            parentPanelId:
          placement.parentPanelId
          || null,

            order:
          Math.max(
              0,
              ...diagram.nodes.map(
                  item =>
                      item.order || 0
              )
          ) + 1,

            visible: true,
            locked: false,

            personCard,

            appearance: {
                ...defaults.appearance,
                paintOverrides: {
                    ...defaults.appearance.paintOverrides,
                    stroke: false
                },

                fill: {
                    color: '#173029',
                    opacity: 100,
                    enabled: true
                },

                stroke: {
                    color: '#62D99A',
                    opacity: 100,
                    enabled: !standardCard
                },

                strokeWidth: 2
            }
        };

        diagram.nodes.push(
            createdNode
        );

        if (anchorNode && relative)
        {
            connectGeneographCreatedRelative(
                anchorNode,
                createdNode,
                relative.type,
                relativeConfiguration
            );
        }

        selectGeneographNode(
            createdNode.id
        );
    }

    touchGeneographBoard();

    closeModal();

    renderGeneographEditorPreserveScroll();

    if (createdNode && addAnother && relative)
    {
        openGeneographPersonModal('', { relative: { ...relative,
            familySelection: relativeConfiguration.value === 'unknown-father'
                ? geneoRelativeFamilyDefault({ ...relative, familySelection: '' }) : relativeConfiguration.value,
            detailType: relativeConfiguration.detailType } });
        return;
    }

    if (createdNode)
    {
        requestAnimationFrame(() =>
        {
            main
                .querySelector(
                    `[data-geneo-node="${CSS.escape(createdNode.id)}"]`
                )
                ?.focus({ preventScroll: true });
        });
    }

    if (createdNode && relative)
    {
        geneoToast(
            'pickers.relativeAddedToBoard',
            { relative: capitalize(geneoRelativeLabel(relative.type)) }
        );

        return;
    }

    geneoToast(existing ? 'personDialog.updated' : 'personDialog.added');
}

function bindGeneographPersonModal(personId = '', options = {})
{
    const form = modalBackdrop.querySelector('#geneoPersonForm');
    form?.addEventListener('toggle', event =>
    {
        if (event.target.matches('.geneo-relative-family'))
            event.target.querySelector('summary')?.setAttribute('aria-expanded', String(event.target.open));
    }, true);
    const statusButton = modalBackdrop.querySelector('#geneoPersonStatusButton');
    const statusMenu = modalBackdrop.querySelector('#geneoPersonStatusMenu');
    bindGenealogyDateFields(modalBackdrop);
    bindPlaceComboboxes(modalBackdrop);
    // Applying a structured calendar date does not fire native input/change.
    form?.addEventListener('genealogy-date-committed', () =>
        scheduleGeneographPersonPossibleMatchesRefresh(options));
    modalBackdrop.querySelector('#geneoRelativePartnerType')?.addEventListener('change', event =>
    {
        const section = modalBackdrop.querySelector('[data-geneo-relative-config]');
        updatePartnerRelationshipFields(section, event.target.value);
        const marriage = section.querySelector('[data-geneo-relative-marriage]');
        if (marriage) marriage.hidden = !partnerRelationshipDefinition(event.target.value).showsMarriageType;
    });
    modalBackdrop.querySelector('#geneoPersonGender')?.addEventListener('change', () =>
    {
        updateGeneographPersonModalConditionalFields();
        scheduleGeneographPersonPossibleMatchesRefresh(options);
    });
    statusButton?.addEventListener('click', event =>
    {
        event.stopPropagation();
        const open = Boolean(statusMenu?.hidden);
        if (statusMenu) statusMenu.hidden = !open;
        statusButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    statusMenu?.querySelectorAll('[data-geneo-person-status]').forEach(button => button.addEventListener('click', () =>
    {
        const status = button.dataset.geneoPersonStatus;
        modalBackdrop.querySelector('#geneoPersonLivingStatus').value = status;
        modalBackdrop.querySelector('#geneoPersonStatusLabel').textContent = geneoLivingStatusLabel(status);
        const dot = modalBackdrop.querySelector('.add-person-status-current .add-person-status-dot');
        if (dot) dot.className = `add-person-status-dot ${statusDotClass(status)}`;
        statusMenu.hidden = true;
        statusButton.setAttribute('aria-expanded', 'false');
        statusMenu.querySelectorAll('[data-geneo-person-status]').forEach(option =>
        {
            const selected = option.dataset.geneoPersonStatus === status;
            option.classList.toggle('active', selected);
            option.setAttribute('aria-selected', selected ? 'true' : 'false');
            const check = option.querySelector('[data-status-check]');
            if (check) check.innerHTML = selected ? icon.check : '';
        });
        updateGeneographPersonModalConditionalFields({ clearDeath: true });
        scheduleGeneographPersonPossibleMatchesRefresh(options);
    }));

    bindGeneographPersonPossibleMatchCard(
        options
    );

    [
        '#geneoPersonFirstName',
        '#geneoPersonMiddleName',
        '#geneoPersonLastName',
        '#geneoPersonMaidenName',
        '#geneoPersonBirthDate',
        '#geneoPersonDeathDate',
        '#geneoPersonBirthPlace',
        '#geneoPersonDeathPlace'
    ].forEach(selector =>
    {
        const input =
            modalBackdrop.querySelector(
                selector
            );

        if (!input) return;

        input.addEventListener(
            'input',
            () =>
                scheduleGeneographPersonPossibleMatchesRefresh(
                    options
                )
        );

        input.addEventListener(
            'change',
            () =>
                scheduleGeneographPersonPossibleMatchesRefresh(
                    options
                )
        );
    });

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            saveGeneographPersonModal(
                personId,
                options
            );
        }
    );
    updateGeneographPersonModalConditionalFields();
}

function openGeneographPersonModal(
    personId = '',
    options = {}
)
{
    const person =
        personId
            ? getGeneographPerson(personId)
            : null;

    if (personId && !person) return;

    if (
        geneoPersonPossibleMatchState
            .refreshFrame
    )
    {
        cancelAnimationFrame(
            geneoPersonPossibleMatchState
                .refreshFrame
        );
    }

    geneoPersonPossibleMatchState = {
        selectedPersonId: '',
        refreshFrame: null,
        index: null,
        indexProjectId: '',
        peopleLength: -1,
        placesLength: -1,
        lastHtml: ''
    };

    openModal(
        renderGeneographPersonModal(
            person,
            options
        )
    );

    bindGeneographPersonModal(
        person?.id || '',
        options
    );
}

function openAddGeneographPersonModal()
{
    openGeneographPersonModal('', { gender: geneoToolbarPersonGender() });
}
