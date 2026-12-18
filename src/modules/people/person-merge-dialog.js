// The Merge people dialog (#1041): words for the plan of person-merge.js, shown in the
// shared record merge dialog. Compare people in the Review center opens it.

function personMergeText(key, options)
{
    return peopleText(`merge.${key}`, options);
}

function personMergeNames(ids)
{
    return new Intl.ListFormat(i18nLanguage()).format(ids.map(id => peopleDisplayPersonName(getPerson(id))));
}

function personMergePlaceText(person, record, path)
{
    return [peopleDisplayPlaceEvent('person', person, `${path}.placeText`, record?.placeId, record?.placeText || ''), record?.address]
        .filter(Boolean).join(', ');
}

function personMergeShortText(text)
{
    const value = String(text || '').trim();
    return value.length > 240 ? `${value.slice(0, 240).trimEnd()}…` : value;
}

// A fact on one line: what it records, its dates and its place.
function personMergeFactText(person, fact, list)
{
    const path = `${list}.${fact.id}`;
    const own = key => localizedBuiltInSampleField('person', person, `${path}.${key}`,
        { projectId: person.projectId, currentValue: String(fact[key] || '') });
    const values = fact.tag === 'RELI' ? [peopleText(`facts.religions.${String(fact.value || '').toLowerCase()}`, { defaultValue: fact.value || '' })]
        : [own('institutionName'), own('value'), own('company'), own('description')];
    const period = [formatGenealogyDateLabel(fact.fromDate), formatGenealogyDateLabel(fact.toDate)];
    const dates = period.some(Boolean) ? period.map(text => text || '…').join(' – ') : formatGenealogyDateLabel(fact.date);
    return [...new Set([...values, dates, personMergePlaceText(person, fact, path), personMergeShortText(own('notes'))])].filter(Boolean).join(' · ');
}

function personMergeFactLabel(person, fact)
{
    if (fact.tag === 'FACT')
        return localizedBuiltInSampleField('person', person, `attributes.${fact.id}.type`, { projectId: person.projectId, currentValue: String(fact.type || '') })
            || peopleText('facts.customFact');
    if (['EDUC', 'OCCU'].includes(fact.tag)) return repeatableFactLabel(fact.tag);
    const single = Object.keys(PERSON_MERGE_SINGLE_FACTS).find(key => PERSON_MERGE_SINGLE_FACTS[key].tag === personMergeFactTag(fact));
    return single ? peopleText(`facts.${single}`) : fact.typeLabel || fact.eventType || fact.type || personMergeFactTag(fact);
}

function personMergeFieldLabel(key)
{
    return peopleText({
        prefix: 'facts.prefix', first: 'editor.firstName', middle: 'editor.middleNamePatronym', last: 'editor.lastName',
        maiden: 'editor.maidenName', suffix: 'facts.suffix', alternativeNames: 'facts.alternativeNames', gender: 'common.gender',
        livingStatus: 'profile.livingStatus', birthDate: 'profile.birthDate', birthPlace: 'common.birthPlace',
        deathDate: 'profile.deathDate', deathPlace: 'common.deathPlace', deathCause: 'facts.causeOfDeath',
        baptism: 'facts.baptism', burial: 'facts.burial', religion: 'facts.religion', biography: 'biography.title',
        primaryPhoto: 'merge.primaryPhoto'
    }[key]);
}

function personMergeFieldText(person, key)
{
    if (PERSON_MERGE_NAME_FIELDS.includes(key)) return peopleDisplayPersonSegment(person, key);
    if (PERSON_MERGE_SINGLE_FACTS[key]) return personMergeFactText(person, personMergeSingleFact(person, key), PERSON_MERGE_SINGLE_FACTS[key].list)
        || personMergeText('noDetails');
    const vital = key.startsWith('birth') ? 'birth' : 'death';
    switch (key)
    {
        case 'alternativeNames': return person.profile.alternativeNames;
        case 'gender': return peopleText(`common.${person.gender}`);
        case 'livingStatus': return peopleText(`common.${person.livingStatus.toLowerCase()}`, { context: person.gender });
        case 'birthDate': case 'deathDate': return formatGenealogyDateLabel(person[vital]);
        case 'birthPlace': case 'deathPlace': return personMergePlaceText(person, person[vital], vital);
        case 'deathCause': return localizedBuiltInSampleField('person', person, 'death.cause', { projectId: person.projectId, currentValue: person.death.cause });
        case 'biography': return personMergeShortText(personBiographyDisplayText(person));
        case 'primaryPhoto': return photoDisplayTitle(getPhoto(person.primaryPhotoId, { projectId: person.projectId })) || peopleText('profile.photo');
    }
}

// The differing fields of a plan for the shared dialog.
function personMergeDialogFields(plan)
{
    const people = [plan.keepId, plan.removeId].map(getPerson);
    return plan.fields.map(({ key, values, defaultId }) => ({
        key, defaultId, label: personMergeFieldLabel(key),
        texts: Object.fromEntries(people.map(person => [person.id, values[person.id] ? personMergeFieldText(person, key) : ''])),
        media: key === 'primaryPhoto' ? Object.fromEntries(people.filter(person => values[person.id])
            .map(person => [person.id, renderPersonAvatar(person, 'small-avatar')])) : {}
    }));
}

function personMergeBlockerText({ code, details })
{
    return personMergeText(`blocked.${code}`, {
        partner: details.partnerId && personMergeNames([details.partnerId]),
        parent: details.parentId && personMergeNames([details.parentId]),
        child: details.childId && personMergeNames([details.childId]),
        parents: details.parentIds && personMergeNames(details.parentIds)
    });
}

// What moves without a choice: relatives and links from other records.
function personMergeNotes(plan)
{
    const relatives = ['parents', 'partners', 'children'].filter(key => plan.relatives[key].length)
        .map(key => `${peopleText(`relationships.${key}`)}: ${personMergeNames(plan.relatives[key])}`);
    const links = ['media', 'archiveFiles', 'notes', 'sourceLinks', 'links', 'boards']
        .reduce((count, key) => count + (plan.changed.get(key)?.size || 0), 0);
    return [
        relatives.length ? personMergeText('addedRelatives', { relatives: relatives.join('; ') }) : '',
        plan.combinedPartnerIds.length ? personMergeText('combinedPartner', { partners: personMergeNames([...new Set(plan.combinedPartnerIds)]) }) : '',
        ...plan.notes.map(({ details }) => personMergeText('partnershipType', {
            partner: personMergeNames([details.partnerId]), type: partnerRelationshipTypeLabel(details.type) })),
        links ? personMergeText('movedLinks', { count: links }) : ''
    ].filter(Boolean);
}

function openPersonMergeModal(projectId, leftId, rightId)
{
    const available = () => currentProjectId() === projectId && [leftId, rightId].every(id => getPerson(id)?.projectId === projectId);
    if (!available()) return;
    const plan = ({ keepId, removeId, picks, excluded }) => planPersonMerge(projectId, keepId, removeId, { picks, excludedFactIds: excluded });
    openRecordMergeModal({
        title: personMergeText('title'),
        description: personMergeText('description'),
        prompt: personMergeText('prompt'),
        keepLabel: personMergeText('keepPerson'),
        records: [leftId, rightId].map(id => ({ id, name: peopleDisplayPersonName(getPerson(id)), icon: icon.people })),
        renderCard: id =>
        {
            const person = getPerson(id);
            const years = [timelineYearFromValue(person.birth), timelineYearFromValue(person.death)].filter(Boolean).join(' – ');
            const place = personMergePlaceText(person, person.birth, 'birth');
            return `<span class="person-merge-card">${renderPersonAvatar(person, 'small-avatar')}<span>
                <strong data-user-content>${escapeHtml(peopleDisplayPersonName(person))}</strong>
                ${years ? `<small>${escapeHtml(years)}</small>` : ''}
                ${place ? `<small data-user-content>${escapeHtml(place)}</small>` : ''}
            </span></span>`;
        },
        fields: (keepId, removeId) => personMergeDialogFields(planPersonMerge(projectId, keepId, removeId)),
        items: (keepId, removeId) =>
        {
            const removed = getPerson(removeId);
            return planPersonMerge(projectId, keepId, removeId).facts.filter(item => !item.sameAs).map(({ fact, list }) => ({
                key: fact.id, label: personMergeFactLabel(removed, fact), text: personMergeFactText(removed, fact, list)
            }));
        },
        itemsTitle: personMergeText('facts'),
        itemsHint: personMergeText('factsHint'),
        review: draft =>
        {
            const current = plan(draft);
            return { errors: current.blockers.map(personMergeBlockerText), notes: current.blockers.length ? [] : personMergeNotes(current) };
        },
        confirm: draft =>
        {
            const { ok, blockers } = available()
                ? mergePeople(projectId, draft.keepId, draft.removeId, { picks: draft.picks, excludedFactIds: draft.excluded })
                : { ok: false, blockers: [{ code: 'unavailable', details: {} }] };
            if (!ok)
            {
                showToast(personMergeBlockerText(blockers[0]));
                return false;
            }
            closeModal({ force: true });
            openPeopleProfileFromRow(draft.keepId);
            showToast(personMergeText('done'));
            return true;
        }
    });
}
