const PROJECT_RELATIONSHIP_DOMAINS = Object.freeze(['people', 'families']);
const PROJECT_MEDIA_ALBUM_DOMAINS = Object.freeze(['media', 'albums']);

function projectPeopleIndex(context)
{
    return context.read('people:index', ['people'], projectId =>
    {
        const raw = new Map();
        const eligible = new Map();
        const people = getPeople(projectId);
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
        if (trace) appPerf.count(trace, 'projectPeople', people.length);
        for (const person of people)
        {
            if (!person?.id || raw.has(person.id)) continue;
            raw.set(person.id, person);
            if (!person.deleted) eligible.set(person.id, person);
        }
        return Object.freeze({
            rawById: readOnlyProjectMap(raw),
            eligibleById: readOnlyProjectMap(eligible),
            eligible: Object.freeze([...eligible.values()])
        });
    });
}

// One record per person for the people pickers. Building the search text of every person is
// slow in a large project (#923), so it is filled on first use, and prepareProjectPersonSearch
// fills the rest in short steps while a picker is open.
function projectPersonSearch(context)
{
    return context.read('people:link-search', ['people', 'places'], () =>
        Object.freeze(projectPeopleIndex(context).eligible.map(person =>
            ({ person, name: peopleDisplayPersonName(person), text: null, normalizedName: '', nameParts: null }))),
    [state.language]);
}

function fillPersonSearchEntry(entry)
{
    if (entry.text !== null) return;
    const { person, name } = entry;
    // People are found by name and dates; places are shown beside them as evidence but never matched.
    entry.text = personSearchHaystack(person, [name, albumPhotoPersonDates(person)], { places: false });
    entry.normalizedName = normalizePersonSearch(name);
    entry.nameParts = [person.names?.first, person.names?.middle, person.names?.last, person.names?.maiden]
        .filter(Boolean).map(normalizePersonSearch);
}

// How well a person matches the typed words; 0 means no match.
function personSearchScore(entry, tokens)
{
    fillPersonSearchEntry(entry);
    if (!personSearchMatches(tokens, entry.text)) return 0;
    const query = tokens.join(' ');
    if (entry.normalizedName === query) return 500;
    if (entry.normalizedName.startsWith(query)) return 400;
    if (entry.nameParts.some(part => part.startsWith(query))) return 300;
    return entry.normalizedName.includes(query) ? 200 : 100;
}

let personSearchBeingPrepared = null;

// Pickers call this after each result list; a list that is ready or already in work costs nothing.
function prepareProjectPersonSearch(projectId)
{
    const entries = projectPersonSearch(acquireProjectReadModel(projectId));
    if (personSearchBeingPrepared === entries) return;
    personSearchBeingPrepared = entries;
    let next = 0;
    const step = () =>
    {
        // An edit or another project replaced the list.
        if (personSearchBeingPrepared !== entries
            || projectPersonSearch(acquireProjectReadModel(projectId)) !== entries) return;
        const end = performance.now() + 24;
        while (next < entries.length && performance.now() < end) fillPersonSearchEntry(entries[next++]);
        if (next < entries.length) setTimeout(step);
    };
    setTimeout(step);
}

function projectFamilyIndex(context)
{
    return context.read('families:index', PROJECT_RELATIONSHIP_DOMAINS, projectId =>
    {
        const people = projectPeopleIndex(context);
        const families = [];
        const byId = new Map();
        const byParent = new Map();
        const byChild = new Map();
        const add = (index, id, family) =>
        {
            if (!id || !people.rawById.has(id)) return;
            if (!index.has(id)) index.set(id, []);
            index.get(id).push(family);
        };
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
        let membershipVisits = 0;
        if (projectId)
        {
            const records = centralFamilyRecords();
            if (trace) appPerf.count(trace, 'familyRecordsScanned', records.length, true);
            for (const family of records)
            {
                if (!family || (family.projectId && family.projectId !== projectId)) continue;
                const parents = new Set([familyPartnerAId(family), familyPartnerBId(family)]);
                const children = new Set(family.childIds || []);
                if (!family.projectId && ![...parents, ...children].some(id => people.rawById.has(id))) continue;
                families.push(family);
                if (family.id && !byId.has(family.id)) byId.set(family.id, family);
                for (const id of parents) add(byParent, id, family);
                for (const id of children) add(byChild, id, family);
                if (trace) membershipVisits += parents.size + children.size;
            }
        }
        for (const bucket of [...byParent.values(), ...byChild.values()]) Object.freeze(bucket);
        const empty = Object.freeze([]);
        if (trace)
        {
            appPerf.count(trace, 'projectFamilies', families.length);
            appPerf.count(trace, 'membershipEdgesVisited', membershipVisits, true);
        }
        return Object.freeze({
            families: Object.freeze(families),
            byId: readOnlyProjectMap(byId),
            lookupPerson: id => people.rawById.get(id) || null,
            parentFamilies: id => byChild.get(id) || empty,
            partnerFamilies: id => byParent.get(id) || empty
        });
    });
}

// Each person's parents, children and partners, for the kinship engine.
function projectRelationshipGraph(context)
{
    return context.read('families:graph', PROJECT_RELATIONSHIP_DOMAINS, id =>
        buildPersonRelationshipGraph(id, projectPeopleIndex(context).eligible, projectFamilyIndex(context).families,
            projectFamilyIndex(context).lookupPerson));
}

// Who each person is to the reference person: kinship descriptors for formatKinshipLabel().
function projectRelationshipLabels(context, referenceId)
{
    return context.read('families:labels', PROJECT_RELATIONSHIP_DOMAINS, () =>
        readOnlyProjectMap(buildPersonRelationshipMap(referenceId, projectRelationshipGraph(context),
            projectFamilyIndex(context).lookupPerson)), [referenceId]);
}

// Person-to-person steps on the route a relationship descriptor names.
function kinshipDescriptorSteps(descriptor)
{
    switch (descriptor.kind)
    {
        case 'self': return 0;
        case 'blood': return descriptor.up + descriptor.down;
        case 'partner': return 1;
        case 'inLaw': return descriptor.via === 'coParent' ? 3 : 1 + (descriptor.up || 0) + (descriptor.down || 0);
        case 'step': return descriptor.role === 'sibling' ? 3 : 2;
        default: return descriptor.links + (descriptor.closeness - 3000 - descriptor.links * 1000);
    }
}

// How one person is related to another, for the relationship diagram: the closest
// relationship, as the labels word it, and every line between them, that relationship's
// line first. Every blood line is kept. A line through partner, step or guardian links may
// cross one more link than the closest and take at most two more steps, which keeps a
// mother-in-law who is also an aunt but leaves out routes that only marry out of the
// family and back in. People with no connection have no relationship and no lines. The
// first person's labels are kept under their own key, so comparing two people never
// evicts the default person's labels.
function projectRelationshipLines(context, fromId, toId)
{
    const lookupPerson = projectFamilyIndex(context).lookupPerson;
    const labels = context.read('families:pairLabels', PROJECT_RELATIONSHIP_DOMAINS, () =>
        buildPersonRelationshipMap(fromId, projectRelationshipGraph(context), lookupPerson), [fromId]);
    return context.read('families:lines', PROJECT_RELATIONSHIP_DOMAINS, () =>
    {
        const closest = labels.get(toId) || null;
        if (!closest) return Object.freeze({ closest, lines: Object.freeze([]) });
        const links = closest.kind === 'marriage' ? closest.links : ['self', 'blood'].includes(closest.kind) ? 0 : 1;
        const lines = kinshipLines(projectRelationshipGraph(context), fromId, toId,
            { lookupPerson, maxLinks: links + 1, maxLinkSteps: kinshipDescriptorSteps(closest) + 2 });
        const first = lines.findIndex(line => line.descriptor.kind === closest.kind
            && line.descriptor.closeness === closest.closeness);
        return Object.freeze({ closest, lines: Object.freeze(first > 0
            ? [lines[first], ...lines.filter((line, index) => index !== first)] : lines) });
    }, [fromId, toId]);
}

// People related to one reference person through recorded family links. Every
// parent link counts (adoptive and foster included). Relations combine as a union;
// generations (a number, or Infinity) limits ancestors and descendants, and for blood
// relatives how far up the shared ancestor may be. Partners adds the partners of
// everyone found by the other relations. The reference person is always included.
function projectRelativeIds(context, referenceId, relations, generations)
{
    const chosen = [...new Set(relations)].sort();
    return context.read('families:relatives', PROJECT_RELATIONSHIP_DOMAINS, () =>
    {
        const families = projectFamilyIndex(context);
        const parentsOf = id => families.parentFamilies(id)
            .flatMap(family => [familyPartnerAId(family), familyPartnerBId(family)])
            .filter(other => other && other !== id);
        const childrenOf = id => families.partnerFamilies(id).flatMap(family => family.childIds || []);
        const partnersOf = id => families.partnerFamilies(id)
            .map(family => familyPartnerId(family, id)).filter(Boolean);
        const walk = (starts, next, depth = Infinity) =>
        {
            const found = new Set(starts);
            let frontier = [...starts];
            for (let level = 0; level < depth && frontier.length; level++)
            {
                frontier = frontier.flatMap(next).filter(id => !found.has(id));
                frontier.forEach(id => found.add(id));
            }
            return found;
        };
        const result = new Set(families.lookupPerson(referenceId) ? [referenceId] : []);
        if (!result.size) return Object.freeze(result);
        const add = ids => ids.forEach(id => result.add(id));
        if (chosen.includes('ancestors')) add(walk([referenceId], parentsOf, generations));
        if (chosen.includes('descendants')) add(walk([referenceId], childrenOf, generations));
        if (chosen.includes('siblings'))
            add(parentsOf(referenceId).flatMap(childrenOf));
        if (chosen.includes('blood'))
            add(walk([...walk([referenceId], parentsOf, generations)], childrenOf));
        if (chosen.includes('partners')) add([...result].flatMap(partnersOf));
        return Object.freeze(new Set([...result].filter(id => families.lookupPerson(id))));
    }, [referenceId, chosen.join(','), generations]);
}

function projectMediaAlbumIndex(context)
{
    return context.read('media:albumIndex', PROJECT_MEDIA_ALBUM_DOMAINS, projectId =>
    {
        const albumsById = new Map();
        const photosById = new Map();
        const countsByAlbumId = new Map();
        const automaticPreviewByAlbumId = new Map();
        const previewByAlbumId = new Map();
        if (projectId)
        {
            const albums = typeof getProjectAlbums === 'function'
                ? getProjectAlbums(projectId)
                : (sampleData.albums || []).filter(album => album?.projectId === projectId);
            for (const album of albums)
            {
                if (!album?.id || albumsById.has(album.id)) continue;
                albumsById.set(album.id, album);
                countsByAlbumId.set(album.id, 0);
            }
            const photos = typeof getProjectPhotos === 'function'
                ? getProjectPhotos(projectId)
                : (sampleData.media || []).filter(photo => photo?.projectId === projectId);
            const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
            if (trace) appPerf.count(trace, 'projectPhotos', photos.length, true);
            for (const photo of photos)
            {
                if (!photo?.id || photosById.has(photo.id)) continue;
                photosById.set(photo.id, photo);
                const seenAlbums = new Set();
                for (const albumId of (photo.albumIds || []))
                {
                    if (!albumId || seenAlbums.has(albumId) || !albumsById.has(albumId)) continue;
                    seenAlbums.add(albumId);
                    countsByAlbumId.set(albumId, (countsByAlbumId.get(albumId) || 0) + 1);
                    const automatic = automaticPreviewByAlbumId.get(albumId);
                    if (!automatic || compareAlbumAutomaticPreview(photo, automatic) < 0)
                        automaticPreviewByAlbumId.set(albumId, photo);
                }
            }
            // A custom cover (#644) wins while it is still a member photo of the album.
            for (const [albumId, album] of albumsById)
            {
                const cover = album.coverPhotoId ? photosById.get(album.coverPhotoId) : null;
                const custom = cover && (cover.albumIds || []).includes(albumId) ? cover : null;
                const preview = custom || automaticPreviewByAlbumId.get(albumId);
                if (preview) previewByAlbumId.set(albumId, preview);
            }
        }
        return Object.freeze({
            albumsById: readOnlyProjectMap(albumsById),
            photosById: readOnlyProjectMap(photosById),
            countsByAlbumId: readOnlyProjectMap(countsByAlbumId),
            automaticPreviewByAlbumId: readOnlyProjectMap(automaticPreviewByAlbumId),
            previewByAlbumId: readOnlyProjectMap(previewByAlbumId)
        });
    });
}
