// Geneograph inspector controls: names, node headers, person cards and appearance.

function geneoRelationshipEditorFingerprint(editor)
{
    return JSON.stringify([...editor.querySelectorAll('input, select')]
        .filter(input => !input.matches('[data-geneo-show-relationship-dates]'))
        .map(input => [input.id, input.value, input.dataset.placeId || '', input.dataset.placeCoordinates || '']));
}

function saveGeneographPartnerRelationship(editor)
{
    const connection = selectedGeneographConnection();
    const family = connection?.kind === 'family-partner' ? getGeneographFamily(connection.familyId) : null;
    if (!connection || !family || !editor) return false;
    const relationshipType = editor.querySelector('[data-geneo-relationship-type]')?.value || 'Married';
    const definition = partnerRelationshipDefinition(relationshipType);
    const startDate = collectGenealogyDateField('geneoRelationshipStartDate');
    const endDate = definition.hasEnd ? collectGenealogyDateField('geneoRelationshipEndDate') : emptyGenealogyDate('Exact date');
    if (!startDate || (definition.hasEnd && !endDate))
    {
        return false;
    }
    if (definition.hasEnd && !partnerRelationshipDateOrderIsValid(startDate, endDate))
    {
        setGenealogyDateFieldError(editor.querySelector('[data-genealogy-date-field="geneoRelationshipEndDate"]'),
            peopleText('relationships.endDateAfterStart'));
        return false;
    }
    const beforeSnapshot = geneoSnapshot();
    const resolved = geneoRelationshipForFamily(family);
    if (!resolved.relationship)
    {
        geneoToast('controls.relationshipNotUpdated'); return false;
    }
    const focusedId = editor.contains(document.activeElement) ? document.activeElement.id : '';
    geneoPushHistorySnapshot(beforeSnapshot);
    upsertPartnerRelationshipEvents(resolved.relationship, {
        relationshipType,
        marriageType: editor.querySelector('[data-geneo-marriage-type]')?.value || 'Civil',
        startDate,
        startPlace: readPlaceInputValue('[data-partner-relationship-start-place]', editor),
        endDate,
        endPlace: definition.hasEnd ? readPlaceInputValue('[data-partner-relationship-end-place]', editor) : { text: '', selectedPlaceId: '' }
    }, { resolvePlace: geneoResolveBoardPersonPlace });
    resolved.relationship.updatedAt = 'Just now';
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    if (focusedId) requestAnimationFrame(() => main.querySelector(`#${CSS.escape(focusedId)}`)?.focus({ preventScroll: true }));
    return true;
}

// The message blocking these parents from all being the child's biological parents, or ''.
function geneoParentageLineConflict(childId, parentIds)
{
    const result = geneoBiologicalParentIds(childId).filter(id => !parentIds.includes(id));
    for (const parentId of parentIds)
    {
        const parents = result.map(id => getGeneographPerson(id)).filter(Boolean)
            .map(parent => ({ name: geneoPersonDisplayName(parent), gender: parent.gender }));
        const text = biologicalParentRecordedText(parents, getGeneographPerson(parentId)?.gender);
        if (text) return text;
        result.push(parentId);
    }
    return '';
}

function saveGeneographParentageType(select)
{
    const connection = selectedGeneographConnection();
    const family = connection?.kind === 'family-child' ? getGeneographFamily(connection.familyId) : null;
    const childId = geneoPersonIdForNode(connection?.target.nodeId);
    const child = family?.children.find(item => item.personId === childId);
    if (!child) return false;
    // One type for every parent the line comes from, checked against the result for the whole
    // line: the partners count against each other as well as the child's other biological parents.
    const conflict = select.value === 'Biological' ? geneoParentageLineConflict(childId, family.partnerIds) : '';
    if (conflict)
    {
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
        showToast(conflict);
        return false;
    }
    const beforeSnapshot = geneoSnapshot();
    const changed = family.partnerIds.map(parentId => setGeneographParentageType(family, childId, parentId, select.value)).some(Boolean);
    if (!changed) return false;
    geneoPushHistorySnapshot(beforeSnapshot);
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    requestAnimationFrame(() => main.querySelector(`#${CSS.escape(select.id)}`)?.focus({ preventScroll: true }));
    return true;
}

function bindGeneographInspectorNameField(root = main)
{
    const input =
        root.querySelector(
            '[data-geneo-entity-name]'
        );

    if (!input) return;

    const entityType =
        input.dataset.geneoEntityName;

    const entityId =
        input.dataset.geneoEntityId;

    input.addEventListener(
        'keydown',
        event =>
        {
            if (event.key === 'Enter')
            {
                event.preventDefault();
                event.stopPropagation();
                input.blur();
                return;
            }

            if (event.key !== 'Escape')
            {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            const entity =
                getGeneographRenameEntity(
                    entityType,
                    entityId
                );

            input.value =
                normalizeGeneographLayerName(
                    entity?.name
                );

            input.blur();
        }
    );

    input.addEventListener(
        'change',
        event =>
        {
            const changed =
                renameGeneographEntity(
                    entityType,
                    entityId,
                    event.target.value
                );

            if (!changed) return;

            renderGeneographEditorPreserveScroll({
                preserveInspectorScroll: true
            });
        }
    );
}

// Shows a new object name in the inspector, the items list and the card's label without redrawing the canvas.
function refreshGeneographRenamedEntity(node, previousName)
{
    if (state.activeModule !== 'Geneograph' || state.geneoView !== 'board') return;
    const card = node && geneoSceneCurrent()?.cards.get(node.id);
    const label = card?.getAttribute('aria-label') || '';
    if (label.startsWith(previousName))
        card.setAttribute('aria-label', geneoNodeTitle(node) + label.slice(previousName.length));
    if (node) geneoInvalidateSceneNodePaint(node.id);
    const focusedId = document.activeElement?.id;
    refreshGeneographInspectorOnly();
    refreshGeneographSidebarOnly({ action: null });
    if (focusedId && document.activeElement?.id !== focusedId)
        document.getElementById(focusedId)?.focus({ preventScroll: true });
    updateGeneographUndoRedoDisabled();
}

function bindGeneographNodeHeader(root = main)
{
    const node = selectedGeneographNode();
    const connection = node ? null : selectedGeneographConnection();
    const entity = node || connection;
    const entityType = node ? 'node' : 'connection';
    if (!entity) return;
    const renameButton = root.querySelector('[data-geneo-header-rename]');
    const input = root.querySelector('[data-geneo-header-name-input]');
    const heading = root.querySelector('[data-geneo-header-name]');
    if (renameButton && input && heading)
    {
        renameButton.addEventListener('click', () =>
        {
            heading.hidden = true;
            input.hidden = false;
            input.focus({ preventScroll: true });
            input.select();
        });
        let finished = false;
        const finish = (cancel, restoreFocus) =>
        {
            if (finished || input.hidden) return;
            finished = true;
            const originalName = normalizeGeneographLayerName(entity.name);
            const displayedName = node ? geneoNodeTitle(node) : originalName || geneoConnectionLabel(connection);
            if (!cancel)
            {
                const nextName = input.value === displayedName
                    ? originalName
                    : input.value;
                renameGeneographEntity(entityType, entity.id, nextName);
            }
            if (!restoreFocus)
            {
                // A press on a row or control ended the edit: redraw after its click, or the click would be lost.
                const refresh = () => refreshGeneographRenamedEntity(node, displayedName);
                if (document.querySelector(':active'))
                    document.addEventListener('pointerup', () => setTimeout(refresh), { once: true, capture: true });
                else refresh();
                return;
            }
            renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
            requestAnimationFrame(() => main.querySelector('[data-geneo-header-rename]')?.focus({ preventScroll: true }));
        };
        input.addEventListener('keydown', event =>
        {
            if (!['Enter', 'Escape'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            finish(event.key === 'Escape', true);
        });
        input.addEventListener('blur', () => finish(false, false));
    }
    for (const [selector, key] of [['[data-geneo-header-lock]', 'locked'], ['[data-geneo-header-visible]', 'visible']])
    {
        root.querySelector(selector)?.addEventListener('click', () =>
        {
            const current = entityType === 'node' ? getGeneographNode(entity.id) : getGeneographConnection(entity.id);
            if (!current) return;
            geneoPushHistory();
            current[key] = !current[key];
            touchGeneographBoard();
            if (entityType === 'node') refreshGeneographNodesRetained([current], { rebuildConnectors: key === 'visible', refreshSidebar: true });
            else refreshGeneographConnectionsRetained([current], { refreshSidebar: true });
            requestAnimationFrame(() => main.querySelector(selector)?.focus({ preventScroll: true }));
        });
    }
}

function bindGeneographPersonFontControls(root, diagram)
{

    const commit = (
        scaleMap = null
    ) =>
    {
        diagram.personCardDefaults =
            normalizeGeneographPersonCardSettings(
                diagram.personCardDefaults
            );
        if (
            scaleMap instanceof Map
        )
        {
            geneoRestorePersonCardDimensions(
                scaleMap,
                diagram
            );
        }

        diagram.nodes
            .filter(
                node =>
                    node.type === 'person'
            )
            .forEach(
                node =>
                    ensureGeneographPersonCardSize(
                        node,
                        diagram
                    )
            );

        touchGeneographBoard();

        renderGeneographEditorPreserveScroll({
            preserveInspectorScroll: true,
            preserveSidebarScroll: true
        });
    };

    const ensureCustomNode =
        node =>
        {
            if (
                node?.type !== 'person'
            )
            {
                return null;
            }

            if (
                node.personCard?.custom
            !== true
            )
            {
                const heightMode =
                    node.personCard?.heightMode;

                node.personCard =
                    geneoEmptyPersonCardOverrides(
                        true,
                        heightMode
                    );
            }

            node.personCard.fields =
                node.personCard.fields
            || {};

            return node;
        };

    root.querySelectorAll('[data-geneo-person-font]').forEach(input => input.addEventListener('change', () =>
    {
        const key = input.dataset.geneoPersonFont;
        const value = Number(input.value);
        if (input.value.trim() === '' || !input.checkValidity() || !geneoValidPersonCardFontSize(key, value))
        {
            input.reportValidity();
            input.focus();
            return;
        }
        const scope = input.dataset.geneoPersonFontScope;
        if (scope === 'board')
        {
            const style = diagram.personCardDefaults.style;
            if (diagram.personCardDefaults.styleSettings[style][key] === value) return;
            geneoPushHistory();
            diagram.personCardDefaults.styleSettings[style][key] = value;
            commit();
            return;
        }
        const nodes = scope === 'multi'
            ? selectedGeneographNodes().filter(node => node.type === 'person')
            : [getGeneographNode(input.dataset.geneoPersonCardNode)].filter(node => node?.type === 'person');
        const changed = nodes.filter(node =>
        {
            const style = geneoPersonCardEffectiveSettings(node, diagram).style;
            return node.personCard?.styleSettings?.[style]?.[key] !== value;
        });
        if (!changed.length) return;
        geneoPushHistory();
        changed.forEach(node =>
        {
            ensureCustomNode(node);
            const style = geneoPersonCardEffectiveSettings(node, diagram).style;
            node.personCard.styleSettings ||= {};
            node.personCard.styleSettings[style] ||= { fields: {} };
            node.personCard.styleSettings[style][key] = value;
        });
        commit();
    }));

    const resetPersonFonts = (nodes, keys) =>
    {
        const changed = nodes.filter(node =>
        {
            const style = geneoPersonCardEffectiveSettings(node, diagram).style;
            return keys.some(key => geneoValidPersonCardFontSize(key, node.personCard?.styleSettings?.[style]?.[key]));
        });
        if (!changed.length) return;
        geneoPushHistory();
        changed.forEach(node =>
        {
            const style = geneoPersonCardEffectiveSettings(node, diagram).style;
            keys.forEach(key => { node.personCard.styleSettings[style][key] = null; });
        });
        commit();
    };
    root.querySelectorAll('[data-geneo-person-font-reset]').forEach(button => button.addEventListener('click', () =>
        resetPersonFonts([getGeneographNode(button.dataset.geneoPersonCardNode)].filter(node => node?.type === 'person'),
            [button.dataset.geneoPersonFontReset])));
    root.querySelectorAll('[data-geneo-person-font-multi-reset]').forEach(button => button.addEventListener('click', () =>
        resetPersonFonts(selectedGeneographNodes().filter(node => node.type === 'person'),
            [button.dataset.geneoPersonFontMultiReset])));
    return { commit, ensureCustomNode };
}

function bindGeneographPersonFontBoardReset(root, diagram, commit)
{
    root.querySelectorAll('[data-geneo-person-font-board-reset]').forEach(button => button.addEventListener('click', () =>
    {
        const style = diagram.personCardDefaults.style;
        const key = button.dataset.geneoPersonFontBoardReset;
        if (!Object.hasOwn(GENEO_PERSON_CARD_FONT_RANGES, key)) return;
        const current = diagram.personCardDefaults.styleSettings[style];
        const value = GENEO_PERSON_CARD_FONT_DEFAULTS[style][key];
        if (current[key] === value) return;
        geneoPushHistory();
        current[key] = value;
        commit();
    }));
}

function bindGeneographPersonCardStyleControls(root, diagram, commit, ensureCustomNode)
{

    root
        .querySelectorAll(
            '[data-geneo-person-card-style]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const value =
                        button.dataset
                            .geneoPersonCardStyle;

                    const scope =
                        button.dataset
                            .geneoPersonCardScope;

                    if (
                        !geneoPersonCardSettingValueIsValid(
                            'style',
                            value
                        )
                    )
                    {
                        return;
                    }

                    if (scope === 'multi')
                    {
                        const nodes = selectedGeneographNodes().filter(node => node.type === 'person');
                        if (!nodes.length || nodes.every(node =>
                            geneoPersonCardEffectiveSettings(node, diagram).style === value)) return;
                        const scales = geneoCapturePersonCardDimensions(nodes, diagram);
                        geneoPushHistory();
                        nodes.forEach(node =>
                        {
                            ensureCustomNode(node);
                            node.personCard.style = value === diagram.personCardDefaults.style ? null : value;
                        });
                        commit(scales);
                        return;
                    }

                    if (scope === 'board')
                    {
                        if (
                            diagram
                                .personCardDefaults
                                .style
                  === value
                        )
                        {
                            return;
                        }

                        const scales =
                            geneoCapturePersonCardDimensions(
                                diagram.nodes,
                                diagram
                            );

                        geneoPushHistory();

                        const previousStyle =
                            diagram.personCardDefaults.style;

                        const photoByStyle = {
                            ...geneoPersonCardDefaultPhotoPreferences(),
                            ...diagram.personCardDefaults
                                .photoByStyle
                        };

                        photoByStyle[previousStyle] =
                            diagram.personCardDefaults
                                .fields.photo;

                        diagram.personCardDefaults
                            .photoByStyle = photoByStyle;

                        diagram.personCardDefaults
                            .fields.photo =
                                photoByStyle[value];

                        diagram
                            .personCardDefaults
                            .style =
                                value;

                        commit(scales);
                        return;
                    }

                    const node =
                        getGeneographNode(
                            button.dataset
                                .geneoPersonCardNode
                        );

                    if (node?.type !== 'person')
                    {
                        return;
                    }

                    const effective =
                        geneoPersonCardEffectiveSettings(
                            node,
                            diagram
                        );

                    if (
                        effective.style === value
                    )
                    {
                        return;
                    }

                    const scales =
                        geneoCapturePersonCardDimensions(
                            [node],
                            diagram
                        );

                    geneoPushHistory();
                    ensureCustomNode(node);

                    const boardValue =
                        diagram
                            .personCardDefaults
                            .style;

                    node.personCard.style =
                        value === boardValue
                            ? null
                            : value;

                    commit(scales);
                }
            );
        });
}

function bindGeneographPersonCardSettings(root, diagram, commit, ensureCustomNode)
{

    root
        .querySelector(
            '[data-geneo-person-card-reset]'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                const node =
                    getGeneographNode(
                        event.target.dataset
                            .geneoPersonCardNode
                    );

                if (
                    node?.type !== 'person'
                )
                {
                    return;
                }

                if (!geneoPersonHasResettableSettings(node))
                {
                    return;
                }

                geneoPushHistory();
                geneoResetPersonCardSettings(node, diagram);
                commit();
            }
        );

    root.querySelector('[data-geneo-node-appearance-reset]')?.addEventListener('click', event =>
    {
        const node = getGeneographNode(event.currentTarget.dataset.geneoNodeAppearanceReset);
        if (!node || node.type === 'person' || geneoNodeAppearanceIsDefault(node)) return;
        geneoPushHistory();
        node.appearance = structuredClone(geneoNodeDefaults(node.type).appearance);
        touchGeneographBoard();
        refreshGeneographNodesRetained([node]);
    });

    root
        .querySelectorAll(
            '[data-geneo-person-card-setting]'
        )
        .forEach(select =>
        {
            select.addEventListener(
                'change',
                () =>
                {
                    const key =
                        select.dataset
                            .geneoPersonCardSetting;

                    const scope =
                        select.dataset
                            .geneoPersonCardScope;

                    const value = key === 'photoSize'
                        ? Number(select.value)
                        : select.value;

                    if (
                        !geneoPersonCardSettingValueIsValid(
                            key,
                            value
                        )
                    )
                    {
                        return;
                    }

                    if (scope === 'board')
                    {
                        if (
                            normalizeGeneographPersonCardSettings(
                                diagram.personCardDefaults
                            ).styleSettings[diagram.personCardDefaults.style][key] === value
                        )
                        {
                            return;
                        }

                        geneoPushHistory();

                        diagram.personCardDefaults
                            .styleSettings[diagram.personCardDefaults.style][key] = value;

                        commit();
                        return;
                    }

                    const node =
                        getGeneographNode(
                            select.dataset
                                .geneoPersonCardNode
                        );

                    if (node?.type !== 'person')
                    {
                        return;
                    }

                    const effective =
                        geneoPersonCardEffectiveSettings(
                            node
                        );

                    if (
                        effective[key] === value
                        && (key !== 'photoSize'
                            || node.personCard?.styleSettings?.[effective.style]?.photoSize === value)
                    )
                    {
                        return;
                    }

                    geneoPushHistory();
                    ensureCustomNode(node);

                    const style = effective.style;
                    const boardValue = normalizeGeneographPersonCardSettings(
                        diagram.personCardDefaults
                    ).styleSettings[style][key];
                    node.personCard.styleSettings ||= {};
                    node.personCard.styleSettings[style] ||= { fields: {} };
                    node.personCard.styleSettings[style][key] =
                        key === 'photoSize' ? value : value === boardValue ? null : value;

                    commit();
                }
            );
        });
}

// Applies one person-card field toggle at board, style or card scope.
function applyGeneographPersonCardFieldChange(input, diagram, commit, ensureCustomNode)
{
    const field =
        input.dataset
            .geneoPersonCardField;

    const scope =
        input.dataset
            .geneoPersonCardScope;

    if (
        !Object.hasOwn(
            geneoDefaultPersonCardSettings()
                .fields,
            field
        )
    )
    {
        return;
    }

    if (scope === 'board')
    {
        const current =
            diagram
                .personCardDefaults
                .fields[field];

        if (
            current
  === input.checked
        )
        {
            return;
        }

        geneoPushHistory();

        diagram.personCardDefaults.fields[field] = input.checked;
        diagram.personCardDefaults.styleSettings[
            diagram.personCardDefaults.style
        ].fields[field] = input.checked;

        if (field === 'photo')
        {
            diagram.personCardDefaults
                .photoByStyle = {
                    ...geneoPersonCardDefaultPhotoPreferences(),
                    ...diagram.personCardDefaults
                        .photoByStyle,
                    [diagram.personCardDefaults.style]:
        input.checked
                };
        }

        commit();
        return;
    }

    const node =
        getGeneographNode(
            input.dataset
                .geneoPersonCardNode
        );

    if (node?.type !== 'person')
    {
        return;
    }

    const effective =
        geneoPersonCardEffectiveSettings(
            node
        );

    if (
        effective.fields[field]
=== input.checked
    )
    {
        return;
    }

    geneoPushHistory();
    ensureCustomNode(node);

    node.personCard.fields =
        node.personCard.fields
|| {};

    const boardSettings =
        normalizeGeneographPersonCardSettings(
            diagram.personCardDefaults
        );

    const boardValue = boardSettings.styleSettings[
        effective.style
    ].fields[field];

    node.personCard.styleSettings ||= {};
    node.personCard.styleSettings[effective.style] ||= { fields: {} };
    const styleFields = node.personCard.styleSettings[
        effective.style
    ].fields;

    if (field === 'photo')
    {
        node.personCard.photoByStyle =
            node.personCard.photoByStyle
  || {};

        delete styleFields.photo;

        if (input.checked === boardValue)
        {
            delete node.personCard
                .photoByStyle[
                    effective.style
                ];
        }
        else
        {
            node.personCard
                .photoByStyle[
                    effective.style
                ] = input.checked;
        }
    }
    else if (
        input.checked === boardValue
    )
    {
        delete styleFields[field];
    }
    else
    {
        styleFields[field] = input.checked;
    }

    commit();
}

function bindGeneographPersonCardFields(root, diagram, commit, ensureCustomNode)
{

    root
        .querySelectorAll(
            '[data-geneo-person-card-field]'
        )
        .forEach(input =>
        {
            input.addEventListener(
                'change',
                () => applyGeneographPersonCardFieldChange(input, diagram, commit, ensureCustomNode)
            );
        });
}

function bindGeneographPersonCardRadius(root, diagram, commit, ensureCustomNode)
{

    root
        .querySelectorAll(
            '[data-geneo-person-card-radius]'
        )
        .forEach(input =>
        {
            input.addEventListener(
                'change',
                () =>
                {
                    const radius =
                        Math.round(
                            geneoNumber(
                                input.value,
                                8,
                                0,
                                32
                            )
                        );

                    const scope =
                        input.dataset
                            .geneoPersonCardRadius;

                    if (scope === 'board')
                    {
                        if (
                            diagram
                                .personCardDefaults
                                .cornerRadius
                  === radius
                        )
                        {
                            return;
                        }

                        geneoPushHistory();

                        diagram
                            .personCardDefaults
                            .cornerRadius =
                                radius;

                        commit();
                        return;
                    }

                    const node =
                        getGeneographNode(
                            input.dataset
                                .geneoPersonCardNode
                        );

                    if (node?.type !== 'person')
                    {
                        return;
                    }

                    if (
                        geneoPersonCardEffectiveSettings(
                            node
                        ).cornerRadius
                === radius
                    )
                    {
                        return;
                    }

                    geneoPushHistory();
                    ensureCustomNode(node);

                    const boardRadius =
                        geneoCardAppearanceForNode(node, diagram)?.cornerRadius
                        ?? diagram.personCardDefaults.cornerRadius;

                    node.personCard
                        .cornerRadius =
                            radius === boardRadius
                                ? null
                                : radius;

                    commit();
                }
            );
        });
}

function bindGeneographPersonMultiFields(root, diagram, commit, ensureCustomNode)
{

    /*
       * Multi-person presentation controls.
       */
    root
        .querySelectorAll(
            '[data-geneo-person-multi-field]'
        )
        .forEach(input =>
        {
            input.indeterminate =
                input.dataset.mixed
            === 'true';

            input.addEventListener(
                'change',
                () =>
                {
                    const nodes =
                        selectedGeneographNodes()
                            .filter(
                                node =>
                                    node.type
                      === 'person'
                            );

                    if (!nodes.length) return;

                    const field =
                        input.dataset
                            .geneoPersonMultiField;

                    if (
                        !Object.hasOwn(
                            geneoDefaultPersonCardSettings()
                                .fields,
                            field
                        )
                    )
                    {
                        return;
                    }

                    geneoPushHistory();

                    nodes.forEach(node =>
                    {
                        ensureCustomNode(node);

                        const effective =
                            geneoPersonCardEffectiveSettings(
                                node,
                                diagram
                            );

                        const boardSettings =
                            normalizeGeneographPersonCardSettings(
                                diagram.personCardDefaults
                            );

                        const boardValue = boardSettings.styleSettings[
                            effective.style
                        ].fields[field];
                        node.personCard.styleSettings ||= {};
                        node.personCard.styleSettings[effective.style] ||= { fields: {} };
                        const styleFields = node.personCard.styleSettings[
                            effective.style
                        ].fields;

                        if (field === 'photo')
                        {
                            node.personCard.photoByStyle =
                                node.personCard.photoByStyle
                    || {};

                            delete styleFields.photo;

                            if (input.checked === boardValue)
                            {
                                delete node.personCard
                                    .photoByStyle[
                                        effective.style
                                    ];
                            }
                            else
                            {
                                node.personCard
                                    .photoByStyle[
                                        effective.style
                                    ] = input.checked;
                            }
                        }
                        else if (
                            input.checked === boardValue
                        )
                        {
                            delete styleFields[field];
                        }
                        else
                        {
                            styleFields[field] = input.checked;
                        }
                    });

                    commit();
                }
            );
        });
}

function bindGeneographPersonMultiSettings(root, diagram, commit, ensureCustomNode)
{

    root
        .querySelectorAll(
            '[data-geneo-person-multi-setting]'
        )
        .forEach(select =>
        {
            select.addEventListener(
                'change',
                () =>
                {
                    const key =
                        select.dataset
                            .geneoPersonMultiSetting;

                    const value = key === 'photoSize'
                        ? Number(select.value)
                        : select.value;

                    if (
                        !value
                || !geneoPersonCardSettingValueIsValid(
                    key,
                    value
                )
                    )
                    {
                        return;
                    }

                    const nodes =
                        selectedGeneographNodes()
                            .filter(
                                node =>
                                    node.type
                      === 'person'
                                    && (key !== 'photoSize'
                                        || geneoPersonCardEffectiveSettings(node, diagram).style !== 'compact')
                            );

                    if (!nodes.length) return;

                    const scales =
                        geneoCapturePersonCardDimensions(
                            nodes,
                            diagram
                        );

                    geneoPushHistory();

                    nodes.forEach(node =>
                    {
                        ensureCustomNode(node);

                        if (key === 'style')
                        {
                            node.personCard.style =
                                value === diagram.personCardDefaults.style
                                    ? null : value;
                        }
                        else
                        {
                            const style = geneoPersonCardEffectiveSettings(node, diagram).style;
                            const boardValue = normalizeGeneographPersonCardSettings(
                                diagram.personCardDefaults
                            ).styleSettings[style][key];
                            node.personCard.styleSettings ||= {};
                            node.personCard.styleSettings[style] ||= { fields: {} };
                            node.personCard.styleSettings[style][key] =
                                key === 'photoSize' ? value : value === boardValue ? null : value;
                        }
                    });

                    commit(scales);
                }
            );
        });

    root.querySelector('[data-geneo-person-multi-reset]')?.addEventListener('click', () =>
    {
        const nodes = selectedGeneographNodes().filter(geneoPersonHasResettableSettings);
        if (!nodes.length) return;
        geneoPushHistory();
        nodes.forEach(node => geneoResetPersonCardSettings(node, diagram));
        commit();
    });
}

function bindGeneographPersonCardControls(root = main)
{
    const diagram =
        selectedGeneographDiagram();

    if (!diagram) return;
    const { commit, ensureCustomNode } = bindGeneographPersonFontControls(root, diagram);
    bindGeneographPersonFontBoardReset(root, diagram, commit);
    bindGeneographPersonCardStyleControls(root, diagram, commit, ensureCustomNode);
    bindGeneographPersonCardSettings(root, diagram, commit, ensureCustomNode);
    bindGeneographPersonCardFields(root, diagram, commit, ensureCustomNode);
    bindGeneographPersonCardRadius(root, diagram, commit, ensureCustomNode);
    bindGeneographPersonMultiFields(root, diagram, commit, ensureCustomNode);
    bindGeneographPersonMultiSettings(root, diagram, commit, ensureCustomNode);
}

function bindGeneographPersonMultiAppearance(root = main)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram) return;
    const selected = () => selectedGeneographNodes().filter(node => node.type === 'person');
    const commit = update =>
    {
        const nodes = selected();
        if (!nodes.length) return;
        geneoPushHistory();
        nodes.forEach(node => update(node));
        touchGeneographBoard();
        refreshGeneographNodesRetained(nodes);
    };
    const updatePaint = (property, field, value) => commit(node =>
    {
        const appearance = geneoResolveVisibleNodeAppearance(node);
        node.appearance[property] = { ...appearance[property], [field]: value };
        node.appearance.paintOverrides ||= { fill: false, stroke: false, text: false };
        node.appearance.paintOverrides[property] = true;
    });

    root.querySelectorAll('[data-geneo-person-multi-paint-hex]')
        .forEach(input => input.addEventListener('change', () =>
        {
            const value = input.value.trim();
            if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value))
            {
                input.setCustomValidity(geneoText('controls.enterAValidHexColor'));
                input.reportValidity();
                input.focus();
                return;
            }
            input.setCustomValidity('');
            updatePaint(input.dataset.geneoPersonMultiPaintHex, 'color', normalizeGeneoHexColor(value));
        }));
    root.querySelectorAll('[data-geneo-person-multi-paint-opacity]')
        .forEach(input => input.addEventListener('change', () =>
        {
            if (input.value.trim() === '' || !input.checkValidity())
            {
                input.reportValidity();
                input.focus();
                return;
            }
            updatePaint(input.dataset.geneoPersonMultiPaintOpacity, 'opacity', Number(input.value));
        }));
    root.querySelectorAll('[data-geneo-person-multi-paint-toggle]')
        .forEach(button => button.addEventListener('click', () =>
        {
            const property = button.dataset.geneoPersonMultiPaintToggle;
            const enabled = selected().every(node =>
                geneoResolveVisibleNodeAppearance(node)[property].enabled === false);
            updatePaint(property, 'enabled', enabled);
        }));
    root.querySelectorAll('[data-geneo-person-multi-appearance]')
        .forEach(input => input.addEventListener('change', () =>
        {
            const key = input.dataset.geneoPersonMultiAppearance;
            let value = input.value;
            if (key === 'strokePattern')
            {
                if (!GENEO_LINE_PATTERNS.includes(value)) return;
            }
            else
            {
                if (value.trim() === '' || !input.checkValidity())
                {
                    input.reportValidity();
                    input.focus();
                    return;
                }
                value = Number(value);
            }
            commit(node =>
            {
                if (key === 'cornerRadius')
                {
                    node.personCard = normalizeGeneographPersonCardOverrides(node.personCard);
                    node.personCard.custom = true;
                    const boardRadius = geneoCardAppearanceForNode(node, diagram)?.cornerRadius
                        ?? diagram.personCardDefaults.cornerRadius;
                    node.personCard.cornerRadius = value === boardRadius ? null : value;
                }
                else
                {
                    node.appearance[key] = value;
                    node.appearance.styleOverrides ||= { strokeWidth: false, strokePattern: false };
                    node.appearance.styleOverrides[key] = true;
                }
            });
        }));
    root.querySelector('[data-geneo-person-multi-apply-gender]')?.addEventListener('click', () =>
        commit(node => geneoApplyPersonGenderAppearance(node, diagram)));
}

function geneoUpdateBulkNodeAppearance(node, property, field, value, diagram)
{
    if (property === 'cornerRadius' && node.type === 'person')
    {
        node.personCard = normalizeGeneographPersonCardOverrides(node.personCard);
        node.personCard.custom = true;
        const inherited = geneoCardAppearanceForNode(node, diagram)?.cornerRadius
            ?? diagram.personCardDefaults.cornerRadius;
        node.personCard.cornerRadius = value === inherited ? null : value;
        return;
    }
    if (field)
    {
        const paint = geneoBulkNodeValue(node, property);
        node.appearance[property] = { ...paint, [field]: value };
        node.appearance.paintOverrides ||= { fill: false, stroke: false, text: false };
        node.appearance.paintOverrides[property] = true;
        return;
    }
    node.appearance[property] = value;
    if (node.type === 'person' && ['strokeWidth', 'strokePattern'].includes(property))
    {
        node.appearance.styleOverrides ||= { strokeWidth: false, strokePattern: false };
        node.appearance.styleOverrides[property] = true;
    }
}

function geneoResetBulkNodeAppearance(node, diagram)
{
    if (node.type !== 'person')
    {
        node.appearance = structuredClone(geneoNodeDefaults(node.type).appearance);
        return;
    }
    const inherited = geneoPersonGenderAppearance(node, diagram);
    for (const key of ['fill', 'stroke', 'text']) node.appearance[key] = structuredClone(inherited[key]);
    node.appearance.strokeWidth = inherited.strokeWidth;
    node.appearance.strokePattern = inherited.strokePattern;
    node.appearance.shadowEnabled = null;
    geneoSetLinkIndicatorOverride(node, null);
    node.appearance.paintOverrides = { fill: false, stroke: false, text: false };
    node.appearance.styleOverrides = { strokeWidth: false, strokePattern: false };
    node.personCard = normalizeGeneographPersonCardOverrides(node.personCard);
    node.personCard.cornerRadius = null;
}
