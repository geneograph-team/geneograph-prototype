// Geneograph person dialog: possible matches.

let geneoPersonPossibleMatchState = {
    selectedPersonId: '',
    refreshFrame: null,
    index: null,
    indexProjectId: '',
    peopleLength: -1,
    placesLength: -1,
    lastHtml: ''
};

function collectGeneographPersonDraftForMatching()
{
    const names = {
        first: readAddPersonModalValue('#geneoPersonFirstName'),
        middle: readAddPersonModalValue('#geneoPersonMiddleName'),
        last: readAddPersonModalValue('#geneoPersonLastName'),
        maiden: readAddPersonModalValue('#geneoPersonMaidenName')
    };
    const birth = addPersonDraftMatchEvent('geneoPersonBirth', '#geneoPersonBirthPlace');
    const isDeceased = readAddPersonModalValue('#geneoPersonLivingStatus') === 'Deceased';
    const death = isDeceased
        ? addPersonDraftMatchEvent('geneoPersonDeath', '#geneoPersonDeathPlace')
        : emptyGenealogyDate();
    return {
        names, birth, death,
        hasSignal: Boolean(Object.values(names).some(value => value.trim())
            || birth.state === 'known' || birth.placeId || birth.placeText
            || death.state === 'known' || death.placeId || death.placeText)
    };
}

function geneoPossibleMatchScoreOptions(options = {})
{
    const anchorNode = options.relative?.anchorNodeId
        ? getGeneographNode(options.relative.anchorNodeId) : null;
    const anchorPerson = anchorNode?.type === 'person'
        ? getGeneographPerson(anchorNode.personId) : null;
    return {
        connectToPersonId: anchorPerson?.treePersonId || '',
        relationshipType: options.relative ? geneoRelativeCategory(options.relative.type) : ''
    };
}

function findGeneographPersonPossibleMatches(options = {}, { fresh = false } = {})
{
    const draft = collectGeneographPersonDraftForMatching();
    const context = geneoPossibleMatchScoreOptions(options);
    if (!addPersonDraftHasSearchEvidence(draft, Boolean(context.connectToPersonId))) return [];

    const projectId = selectedGeneographBoard()?.projectId || currentProjectId();
    if (!projectId) return [];
    const state = geneoPersonPossibleMatchState;
    if (fresh || !state.index || state.indexProjectId !== projectId
        || state.peopleLength !== sampleData.people.length
        || state.placesLength !== sampleData.places.length)
    {
        state.index = PersonMatchEngine.createIndex(
            getPeople(projectId), sampleData.places, sampleData.families, projectId);
        state.indexProjectId = projectId;
        state.peopleLength = sampleData.people.length;
        state.placesLength = sampleData.places.length;
    }
    return PersonMatchEngine.search(state.index, draft, {
        excludeIds: [context.connectToPersonId].filter(Boolean),
        anchorPersonId: context.connectToPersonId,
        relationshipType: context.relationshipType,
        limit: 2
    });
}

function renderGeneographPersonPossibleMatchesCard(
    options = {},
    {
        initial = false
    } = {}
)
{
    const draft =
        initial
            ? { hasSignal: false }
            : collectGeneographPersonDraftForMatching();

    const matches =
        initial
            ? []
            : findGeneographPersonPossibleMatches(
                options
            );

    const selectedStillVisible =
        matches.some(item =>
            item.person.id
          === geneoPersonPossibleMatchState
              .selectedPersonId
        );

    if (
        geneoPersonPossibleMatchState
            .selectedPersonId
        && !selectedStillVisible
    )
    {
        geneoPersonPossibleMatchState
            .selectedPersonId = '';
    }

    const header = `
        <h3>
          ${escapeHtml(i18nT('people:relationships.possibleMatches'))}<br>
          <span class="panel-muted">
            ${escapeHtml(geneoText('personDialog.similarPeople'))}
          </span>
        </h3>
      `;

    if (!draft.hasSignal || !Object.values(draft.names || {})
        .some(value => value.trim().length >= 3))
    {
        return `<div class="modal-side-card" data-geneo-person-possible-matches aria-live="polite">
          ${header}
          <div class="add-person-match-empty">
            ${escapeHtml(geneoText('personDialog.enterNameToCheck'))}
          </div>
        </div>`;
    }

    if (!matches.length)
    {
        return `<div class="modal-side-card" data-geneo-person-possible-matches aria-live="polite">
          ${header}
          <div class="add-person-match-empty">
            ${escapeHtml(geneoText('personDialog.noMatches'))}
          </div>
        </div>`;
    }

    const relative =
        Boolean(
            options.relative
        );

    return `<div class="modal-side-card" data-geneo-person-possible-matches aria-live="polite">
        ${header}
        <div class="add-person-match-list">
          ${matches.map(item =>
                renderAddPersonPossibleMatchRow(
                    item,
                    {
                        context: 'geneograph',
                        selectedPersonId:
                  geneoPersonPossibleMatchState
                      .selectedPersonId
                    }
                )
            ).join('')}
        </div>
        <button
          class="button primary add-person-match-action"
          type="button"
          data-geneo-person-match-action
          ${selectedStillVisible ? '' : 'disabled'}>
          ${icon.link}
          <span>
            ${relative ? i18nT('people:relationships.connectSelected') : geneoText('personDialog.addSelected')}
          </span>
        </button>
      </div>`;
}

function bindGeneographPersonPossibleMatchCard(
    options = {}
)
{
    modalBackdrop
        ?.querySelectorAll(
            '[data-geneo-person-possible-match]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    geneoPersonPossibleMatchState
                        .selectedPersonId =
                            button.dataset
                                .geneoPersonPossibleMatch
                  || '';

                    refreshGeneographPersonPossibleMatches(
                        options,
                        {
                            focusSelected: true
                        }
                    );
                }
            );
        });

    modalBackdrop
        ?.querySelector(
            '[data-geneo-person-match-action]'
        )
        ?.addEventListener(
            'click',
            () =>
                commitGeneographPersonPossibleMatch(
                    options
                )
        );
}

function refreshGeneographPersonPossibleMatches(
    options = {},
    {
        focusSelected = false
    } = {}
)
{
    const current =
        modalBackdrop?.querySelector(
            '[data-geneo-person-possible-matches]'
        );

    if (!current) return;

    const body =
        modalBackdrop.querySelector(
            '.modal-body'
        );

    const scrollTop =
        body?.scrollTop || 0;

    const next = renderGeneographPersonPossibleMatchesCard(options);
    if (next === geneoPersonPossibleMatchState.lastHtml && !focusSelected) return;
    current.outerHTML = next;
    geneoPersonPossibleMatchState.lastHtml = next;

    const refreshed =
        modalBackdrop.querySelector(
            '[data-geneo-person-possible-matches]'
        );

    bindGeneographPersonPossibleMatchCard(
        options
    );

    if (body)
    {
        body.scrollTop = scrollTop;
    }

    if (
        focusSelected
        && geneoPersonPossibleMatchState
            .selectedPersonId
    )
    {
        refreshed
            ?.querySelector(
                `[data-geneo-person-possible-match="${CSS.escape(
                    geneoPersonPossibleMatchState
                        .selectedPersonId
                )}"]`
            )
            ?.focus({
                preventScroll: true
            });
    }
}

function scheduleGeneographPersonPossibleMatchesRefresh(
    options = {}
)
{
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

    geneoPersonPossibleMatchState
        .refreshFrame =
            requestAnimationFrame(() =>
            {
                geneoPersonPossibleMatchState
                    .refreshFrame = null;

                refreshGeneographPersonPossibleMatches(
                    options
                );
            });
}
