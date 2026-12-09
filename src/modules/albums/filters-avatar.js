// ---------- Canonical Albums module ----------

// Albums-owned interface text. Authored photo and album content never passes through it.
function albumsText(key, options = undefined)
{
    return i18nT('albums:' + key, options);
}

const defaultAlbumFilters =
    Object.freeze({
        personId: '',
        placeId: '',
        dateRange: '',
        sourceId: '',
        favouriteOnly:
          false
    });

function albumsPersonFilterOptions()
{
    const projectId =
        currentProjectId();

    const photos =
        getProjectPhotos(projectId);

    const counts =
        new Map();

    let untaggedCount = 0;

    photos.forEach(photo =>
    {
        const personIds =
            Array.isArray(
                photo.personIds
            )
                ? [
                    ...new Set(
                        photo.personIds
                    )
                ]
                : [];

        if (!personIds.length)
        {
            untaggedCount += 1;
        }

        personIds.forEach(personId =>
        {
            const person =
                getPerson(personId);

            if (
                !person
            || person.projectId
              !== projectId
            )
            {
                return;
            }

            counts.set(
                personId,
                (
                    counts.get(personId)
              || 0
                ) + 1
            );
        });
    });

    const collator =
        new Intl.Collator(
            i18nLanguage(),
            {
                sensitivity:
              'base'
            }
        );

    const people =
        getPeople(projectId)
            .filter(person =>
                counts.has(person.id)
            )
            .map(person => ({
                value:
              person.id,
                person,

                label:
              formatPersonFullName(person)
              || albumsText('people.unnamed'),
                recordKind: 'person', records: [person],

                count:
              counts.get(person.id)
              || 0
            }))
            .sort(
                (left, right) =>
                    collator.compare(
                        left.label,
                        right.label
                    )
            );

    return [
        {
            value:
            'none',

            label:
            albumsText('filters.noPeopleTagged'),

            localize:
            true,

            count:
            untaggedCount
        },

        ...people
    ];
}

function albumsPlaceFilterOptions()
{
    const photos =
        getProjectPhotos(
            currentProjectId()
        );

    const counts =
        new Map();

    let unknownCount = 0;

    photos.forEach(photo =>
    {
        const placeId =
            String(
                photo.placeId || ''
            ).trim();

        if (!placeId)
        {
            if (
                !String(
                    photo.placeText || ''
                ).trim()
            )
            {
                unknownCount += 1;
            }

            return;
        }

        counts.set(
            placeId,
            (
                counts.get(placeId)
            || 0
            ) + 1
        );
    });

    const collator =
        new Intl.Collator(
            i18nLanguage(),
            {
                sensitivity:
              'base'
            }
        );

    const places = [
        ...counts.entries()
    ]
        .map(([
            placeId,
            count
        ]) =>
        {
            const place =
                sampleData.places.find(
                    item =>
                        item.id === placeId
                );

            return {
                value:
              placeId,

                label:
              getPlaceDisplay(
                  placeId
              ),
                recordKind: 'place', records: [place],

                /*
            * Alternative names improve searching,
            * but are not displayed or localized.
            */
                keywords:
              place?.alternativeNames
              || [],

                count
            };
        })
        .sort(
            (left, right) =>
                collator.compare(
                    left.label,
                    right.label
                )
        );

    return [
        {
            value:
            'none',

            label:
            albumsText('filters.noKnownPlace'),

            localize:
            true,

            count:
            unknownCount
        },

        ...places
    ];
}

const albumsFilterSchema =
    Object.freeze([
        Object.freeze({
            key:
            'personId',

            get label() { return albumsText('filters.person'); },

            control:
            'combobox',

            multiple:
            false,

            layout:
            'full',

            get placeholder() { return albumsText('filters.searchPeople'); },

            defaultValue:
            '',

            personSearch: true,
            searchOnly: true,
            getPinnedOptions: () => albumsPersonFilterOptions().filter(option => option.value === 'none'),
            getOptions:
            albumsPersonFilterOptions
        }),

        Object.freeze({
            key:
            'placeId',

            get label() { return albumsText('filters.place'); },

            control:
            'combobox',

            multiple:
            false,

            layout:
            'full',

            get placeholder() { return albumsText('filters.searchPlaces'); },

            defaultValue:
            '',

            searchOnly: true,
            getPinnedOptions: () => albumsPlaceFilterOptions().filter(option => option.value === 'none'),
            getOptions:
            albumsPlaceFilterOptions
        }),

        Object.freeze({
            key: 'sourceId',
            get label() { return albumsText('filters.source'); },
            control: 'combobox',
            multiple: false,
            layout: 'full',
            get placeholder() { return albumsText('filters.searchSources'); },
            defaultValue: '',
            searchOnly: true,
            getOptions: connectedSourceFilterOptions
        }),

        Object.freeze({
            key:
            'dateRange',

            get label() { return albumsText('filters.date'); },

            control:
            'select',

            defaultValue:
            '',

            options:
            Object.freeze([
                Object.freeze({
                    value:
                  '',

                    get label() { return albumsText('filters.anyDate'); }
                }),

                Object.freeze({
                    value:
                  'dated',

                    get label() { return albumsText('filters.knownDate'); }
                }),

                Object.freeze({
                    value:
                  'unknown',

                    get label() { return albumsText('filters.unknownDate'); }
                })
            ])
        }),

        Object.freeze({
            key:
            'favouriteOnly',

            get label() { return albumsText('filters.favourites'); },

            control:
            'boolean',

            defaultValue:
            false,

            get checkboxLabel() { return albumsText('filters.favouritesOnly'); }
        })
    ]);

function albumsFiltersWithDefaults(
    filters = state.albumsFilters
)
{
    return cloneSharedFilterValues(
        albumsFilterSchema,
        {
            ...defaultAlbumFilters,
            ...(filters || {})
        }
    );
}

function renderAlbumsFilterFields(
    filters = defaultAlbumFilters,
    prefix = 'albums-filter'
)
{
    return renderSharedFilterFields({
        schema:
          albumsFilterSchema,

        values:
          albumsFiltersWithDefaults(
              filters
          ),

        prefix
    });
}

function bindAlbumsFilterFields(
    root,
    filters,
    prefix,
    onChange =
        () =>
        {}
)
{
    return bindSharedFilterFields(
        root,
        {
            schema:
            albumsFilterSchema,

            values:
            albumsFiltersWithDefaults(
                filters
            ),

            prefix,
            onChange
        }
    );
}

function personPrimaryPhotoId(person)
{
    const centralPerson = getPerson(person?.id) || person;
    const photo = getPhoto(centralPerson?.primaryPhotoId, {
        projectId: centralPerson?.projectId || ''
    });
    return photo?.id || '';
}

function personAvatarInitials(person)
{
    return person?.names ? formatPersonInitials(person) : person?.initials || person?.short || '??';
}

function personAvatarClass(person)
{
    return person?.avatarClass || person?.avatar || '';
}

function personPhotoCropStyle(
    cropValue
)
{
    const crop =
        normalizePersonPhotoCrop(
            cropValue
        );

    return [
        `--person-photo-shift-x:${
            (0.5 - crop.centerX) * 100
        }%`,
        `--person-photo-shift-y:${
            (0.5 - crop.centerY) * 100
        }%`,
        `--person-photo-zoom:${
            crop.zoom
        }`,
        `--person-photo-rotation:${
            crop.rotation
        }deg`
    ].join(';');
}

function faceRegionAttribute(region)
{
    const rect = normalizeFaceRegion(region);
    return rect ? escapeHtml(JSON.stringify(rect)) : '';
}

function positionFaceRegionMedia(media)
{
    const region = normalizeFaceRegion(JSON.parse(media.dataset.faceRegion || 'null'));
    const image = media.querySelector('img.thumb-img, img');
    const target = media.querySelector('.photo-thumbnail') || image;
    if (!region || !image?.naturalWidth || !image?.naturalHeight || !target || !media.clientWidth || !media.clientHeight) return;
    const width = media.clientWidth;
    const height = media.clientHeight;
    const scale = Math.max(width / (region.width * image.naturalWidth), height / (region.height * image.naturalHeight));
    const imageWidth = image.naturalWidth * scale;
    const imageHeight = image.naturalHeight * scale;
    Object.assign(target.style, {
        width: `${imageWidth}px`, height: `${imageHeight}px`,
        left: `${width / 2 - (region.x + region.width / 2) * imageWidth}px`,
        top: `${height / 2 - (region.y + region.height / 2) * imageHeight}px`
    });
}

let faceRegionPositionScheduled = false;
function scheduleFaceRegionPosition()
{
    if (faceRegionPositionScheduled) return;
    faceRegionPositionScheduled = true;
    requestAnimationFrame(() =>
    {
        faceRegionPositionScheduled = false;
        document.querySelectorAll('[data-face-region-media]').forEach(media =>
        {
            positionFaceRegionMedia(media);
            const image = media.querySelector('img.thumb-img, img');
            if (image && !image.dataset.faceRegionBound)
            {
                image.dataset.faceRegionBound = 'true';
                image.addEventListener('load', () => positionFaceRegionMedia(media));
                if (!image.naturalWidth)
                {
                    setTimeout(() => positionFaceRegionMedia(media), 120);
                    setTimeout(() => positionFaceRegionMedia(media), 800);
                }
            }
        });
    });
}

document.addEventListener('load', event =>
{
    const selectorImage = event.target.matches?.('[data-face-region-selector] > img') ? event.target : null;
    if (selectorImage?.naturalWidth && selectorImage?.naturalHeight)
    {
        const stage = selectorImage.parentElement;
        const aspect = selectorImage.naturalWidth / selectorImage.naturalHeight;
        stage.style.aspectRatio = String(aspect);
        stage.style.width = `min(100%, calc(52vh * ${aspect}), ${520 * aspect}px)`;
    }
    const media = event.target.closest?.('[data-face-region-media]');
    if (media) positionFaceRegionMedia(media);
}, true);
window.addEventListener('resize', () => document.querySelectorAll('[data-face-region-media]').forEach(positionFaceRegionMedia));
document.addEventListener('scroll', () => scheduleFaceRegionPosition(), true);

function renderPersonAvatar(
    person,
    className,
    {
        element = 'div',
        attrs = '',
        overlayHtml = '',
        preferCrop = false,
        faceRegionOverride = null,
        deferThumbnail = false
    } = {}
)
{
    const centralPerson =
        getPerson(person?.id)
        || person;

    const primaryPhoto =
        getPhoto(
            personPrimaryPhotoId(
                centralPerson
            ),
            {
                projectId:
              centralPerson?.projectId
              || ''
            }
        ) || person?.embeddedPhoto || null;

    const label =
        peopleDisplayPersonName(centralPerson)
        || person?.name
        || albumsText('avatar.person');

    const classes = [
        'person-avatar',
        className,
        personAvatarClass(person),
        primaryPhoto
            ? 'has-photo'
            : ''
    ]
        .filter(Boolean)
        .join(' ');

    const faceRegion = normalizeFaceRegion(faceRegionOverride)
        || (preferCrop ? null : photoPersonRegion(primaryPhoto, centralPerson?.id));
    if (faceRegion) scheduleFaceRegionPosition();
    const content = primaryPhoto
        ? `
          <span
            class="person-avatar-viewport">
            <span
              class="person-avatar-media${faceRegion ? ' has-face-region' : ''}"
              ${faceRegion ? `data-face-region-media data-face-region="${faceRegionAttribute(faceRegion)}"` : `style="${escapeHtml(personPhotoCropStyle(
                        centralPerson
                            ?.primaryPhotoCrop
                    ))}"`}>
              ${renderPhotoThumbnail(
                    primaryPhoto,
                    {
                        className:
                    'person-avatar-photo',
                        label,
                        deferSource: deferThumbnail
                    }
                )}
            </span>
          </span>
        `
        : `
          <span
            class="person-avatar-initials"
            aria-hidden="true">
            ${escapeHtml(
                personAvatarInitials(person)
            )}
          </span>
        `;

    return `
        <${element}
          class="${escapeHtml(classes)}"
          ${attrs}>
          ${content}
          ${overlayHtml}
        </${element}>
      `;
}

function renderEditablePersonAvatar(person, className, options = {})
{
    const centralPerson = getPerson(person?.id) || person;
    if (!centralPerson?.id) return renderPersonAvatar(person, className, options);
    const name = peopleDisplayPersonName(centralPerson) || person?.name || albumsText('avatar.person');
    const hasPrimaryPhoto = Boolean(getPhoto(centralPerson.primaryPhotoId, {
        projectId: centralPerson.projectId
    }));
    const actionLabel = albumsText(hasPrimaryPhoto ? 'avatar.changePhoto' : 'avatar.addPhoto');
    return `<div class="person-photo-control">
        ${renderPersonAvatar(person, className, options)}
        <button
          class="person-photo-edit-button"
          type="button"
          data-person-photo-edit="${escapeHtml(
                centralPerson.id
            )}"
          aria-label="${escapeHtml(
                albumsText(hasPrimaryPhoto ? 'avatar.changePhotoFor' : 'avatar.addPhotoFor', { name })
            )}"
          title="${escapeHtml(actionLabel)}">
          ${icon.camera}
        </button>
      </div>`;
}

