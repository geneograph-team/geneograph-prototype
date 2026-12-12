// Project dates, names and covers: cover images, positioning and the cover photo picker.

function projectDateTimestamp(value)
{
    if (value instanceof Date)
    {
        const timestamp = value.getTime();

        return Number.isFinite(timestamp)
            ? timestamp
            : null;
    }

    if (
        typeof value === 'number'
        && Number.isFinite(value)
    )
    {
        return value;
    }

    const source =
        String(value || '').trim();

    if (!source)
    {
        return null;
    }

    const timestamp =
        Date.parse(source);

    return Number.isFinite(timestamp)
        ? timestamp
        : null;
}

function formatProjectDate(
    value,
    fallback = i18nT('projects:dates.unknown')
)
{
    const timestamp =
        projectDateTimestamp(value);

    if (timestamp === null)
    {
        return fallback;
    }

    const date =
        new Date(timestamp);

    const locale =
        i18nLocale();

    return new Intl.DateTimeFormat(
        locale,
        {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        }
    )
        .format(date)
        .replace(
            /\s?г\.$/u,
            ''
        );
}

function projectModifiedTimestamp(project)
{
    const timestamp = Date.parse(project?.modifiedAt || '');
    return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

function projectCreatedTimestamp(project)
{
    const timestamp = Date.parse(project?.createdAt || '');
    return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

// labelKey: created, modified or lastModified (projects:dates.*).
function formatProjectDateLabel(timestamp, labelKey)
{
    return i18nT(`projects:dates.${labelKey}`, { date: formatProjectDate(timestamp, i18nT('projects:dates.unknown')) });
}

function formatProjectCreated(project, labelKey = 'created')
{
    return formatProjectDateLabel(projectCreatedTimestamp(project), labelKey);
}

function formatProjectModified(project, labelKey = 'modified')
{
    return formatProjectDateLabel(projectModifiedTimestamp(project), labelKey);
}

// With a `changes` map the caller commits several edits as one invalidation.
function touchProjectModified(project, domains, changes = null)
{
    if (!project) return;
    project.modifiedAt = new Date().toISOString();
    if (changes) recordProjectMutation(changes, project.id, ...domains);
    else markPrototypeSessionEdited(project.id, domains);
}

function updateProjectName(projectId, value, { changes = null } = {})
{
    const project = sampleData.projects.find(item => item.id === projectId);
    const name = cleanEditFieldValue(value);
    if (!project || !name) return false;
    const changed = project.name !== name;
    project.name = name;
    touchProjectModified(project, ['projects'], changes);
    if (changed && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: project.id,
            category: 'project',
            action: 'renamed',
            module: 'Overview',
            targetId: project.id,
            targetType: 'project',
            label: project.name
        });
    }
    return true;
}

const PROJECT_COVER_STYLES = [
    'paper',
    'tree',
    'golden-tree',
    'photo'
];
const GOLDEN_TREE_COVER_SRC = 'assets/covers/panoramic-golden-family-tree-landscape.jpg';
const PAPER_COVER_SRC = 'assets/covers/archival-project-cover.jpg';

function normalizeProjectCoverPosition(position)
{
    const clamp = value => Math.max(0, Math.min(100, Number(value)));
    return {
        x: Number.isFinite(Number(position?.x)) ? clamp(position.x) : 50,
        y: Number.isFinite(Number(position?.y)) ? clamp(position.y) : 50
    };
}

function isProjectCoverStyle(
    coverStyle
)
{
    return PROJECT_COVER_STYLES
        .includes(coverStyle);
}

function normalizeProjectCoverStyle(
    coverStyle
)
{
    return isProjectCoverStyle(
        coverStyle
    )
        ? coverStyle
        : 'paper';
}

function projectCoverPresetImageSource(coverStyle)
{
    if (coverStyle === 'paper') return PAPER_COVER_SRC;
    if (coverStyle === 'golden-tree') return GOLDEN_TREE_COVER_SRC;
    return '';
}

function projectCoverImageSource(project)
{
    const presetSource = projectCoverPresetImageSource(project?.cover);
    if (presetSource) return presetSource;
    if (!project || project.cover !== 'photo') return '';
    const photo = project.coverPhotoId
        ? getPhoto(project.coverPhotoId, { projectId: project.id })
        : null;
    return project.coverImageSrc || photo?.src || '';
}

function resolvedProjectCoverStyle(project)
{
    const style = normalizeProjectCoverStyle(project?.cover);
    return style === 'photo' && !projectCoverImageSource(project) ? 'paper' : style;
}

function projectCoverCssUrl(source)
{
    return new URL(String(source).replace(/['"\\\r\n]/g, ''), document.baseURI).href;
}

// Covers use bounded derivatives instead of repeatedly decoding full-size photos.
// Albums retains the untouched original when the user chooses Add to Albums.
const PROJECT_COVER_MAX_SOURCE_PIXELS = 40_000_000;
const PROJECT_COVER_MAX_SOURCE_EDGE = 12000;
const PROJECT_COVER_MAX_RENDER_EDGE = 2560;
let projectCoverPreviewRatio = 3;

async function prepareProjectCoverImage(source)
{
    if (!source) throw new Error('cover-unavailable');
    const image = new Image();
    await new Promise((resolve, reject) =>
    {
        image.onload = resolve;
        image.onerror = () => reject(new Error('cover-unavailable'));
        image.src = source;
    });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error('cover-unavailable');
    if (Math.max(width, height) > PROJECT_COVER_MAX_SOURCE_EDGE
        || width * height > PROJECT_COVER_MAX_SOURCE_PIXELS)
        throw new Error('cover-too-large');
    const scale = Math.min(1, PROJECT_COVER_MAX_RENDER_EDGE / Math.max(width, height));
    // File-backed images may display successfully but taint Canvas under
    // file://. Keep the validated source instead of trying to re-encode it.
    const fileBacked = !source.startsWith('data:')
        && new URL(source, document.baseURI).protocol === 'file:';
    if (fileBacked || (scale === 1 && !source.startsWith('data:'))) return source;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('cover-unavailable');
    try
    {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const format = source.startsWith('data:image/png') ? 'image/png' : 'image/webp';
        const output = canvas.toDataURL(format, 0.88);
        if (!output.startsWith('data:image/')) throw new Error('cover-unavailable');
        await loadPersonPhotoDimensions(output);
        return output;
    }
    catch
    {
        throw new Error('cover-unavailable');
    }
    finally
    {
        canvas.width = 0;
        canvas.height = 0;
    }
}

function projectCoverValidationMessage(error)
{
    return i18nT(error?.message === 'cover-too-large' ? 'projects:cover.tooLarge' : 'projects:cover.cannotDisplay');
}

function projectHeroPreviewStyleAttribute(coverStyle, source, position)
{
    const style = normalizeProjectCoverStyle(coverStyle);
    const imageSource = projectCoverPresetImageSource(style)
        || (style === 'tree' ? 'assets/covers/full-tree-project-cover.png'
            : style === 'photo' ? source : '');
    const point = normalizeProjectCoverPosition(position);
    return `--cover-preview-aspect:${projectCoverPreviewRatio};--cover-position:${point.x}% ${point.y}%;${imageSource ? `--project-hero-cover:url('${projectCoverCssUrl(imageSource)}');` : ''}`;
}

function projectHeroCoverStyleAttribute(project)
{
    const source = projectCoverImageSource(project);
    if (!source) return '';
    const position = normalizeProjectCoverPosition(project.coverPosition);
    return `--project-hero-cover:url('${projectCoverCssUrl(source)}');--cover-position:${position.x}% ${position.y}%`;
}

function projectCoverStyleAttribute(
    coverStyle,
    photoSource = '',
    position = null
)
{
    const normalizedCover =
        normalizeProjectCoverStyle(
            coverStyle
        );

    const imageSource = projectCoverPresetImageSource(normalizedCover) || photoSource;
    if (normalizedCover !== 'tree' && imageSource)
    {
        const safeSource = projectCoverCssUrl(imageSource);
        const point = normalizeProjectCoverPosition(position);
        return `--cover:url('${safeSource}');background-color:var(--surface-card);background-size:cover;background-position:${point.x}% ${point.y}%;`;
    }

    if (normalizedCover === 'photo') return projectCoverStyleAttribute('paper', '', position);

    return `--cover:url('${projectCoverCssUrl('assets/covers/full-tree-project-cover.png')}');background-color:var(--surface-card);background-size:contain;background-position:center;`;
}

const PROJECT_COVER_OPTION_LABELS = { paper: 'paper', tree: 'tree', 'golden-tree': 'goldenTree', photo: 'photo' };

// Cover choices with a thumbnail of each cover, shared by Project settings and the cover dialog.
function renderProjectCoverOptions(selected, photoSource = '')
{
    const options = Object.entries(PROJECT_COVER_OPTION_LABELS).map(([style, labelKey]) =>
    {
        const active = style === selected;
        return `<button class="project-cover-option ${active ? 'active' : ''}" type="button" data-project-cover-choice="${style}" aria-pressed="${active}">
                <span class="project-cover-option-thumb" aria-hidden="true" style="${projectCoverOptionThumbStyle(style, photoSource)}">${style === 'photo' ? icon.image : ''}</span>
                <span>${escapeHtml(i18nT(`projects:cover.styles.${labelKey}`))}</span>
            </button>`;
    }).join('');
    return `<div class="project-cover-options" role="group" aria-label="${escapeHtml(i18nT('projects:cover.style'))}">${options}</div>`;
}

function projectCoverOptionThumbStyle(style, photoSource)
{
    const source = style === 'photo' ? photoSource
        : projectCoverPresetImageSource(style) || 'assets/covers/full-tree-project-cover.png';
    return source ? `background-image:url('${projectCoverCssUrl(source)}')` : '';
}

function syncProjectCoverOptions(root, selected, photoSource = '')
{
    root.querySelectorAll('[data-project-cover-choice]').forEach(option =>
    {
        const active = option.dataset.projectCoverChoice === selected;
        option.classList.toggle('active', active);
        option.setAttribute('aria-pressed', String(active));
    });
    root.querySelector('[data-project-cover-choice="photo"] .project-cover-option-thumb').style.cssText =
        projectCoverOptionThumbStyle('photo', photoSource);
}

function updateProjectCoverPreview(
    preview,
    coverStyle,
    photoSource = '',
    position = null
)
{
    if (!preview)
    {
        return;
    }

    const normalizedCover =
        normalizeProjectCoverStyle(
            coverStyle
        );

    preview.classList.toggle('tree', normalizedCover === 'tree');
    preview.classList.toggle('has-image-cover', normalizedCover !== 'tree'
        && Boolean(projectCoverPresetImageSource(normalizedCover) || photoSource));
    preview.style.cssText = projectHeroPreviewStyleAttribute(
        normalizedCover, photoSource, position
    );

    preview.dataset.coverStyle =
        normalizedCover;
}

function bindProjectCoverPositioner(preview, { getSource, getPosition, onChange, resetButton })
{
    if (!preview) return () => {};
    let image = null;
    let loadedSource = '';
    let drag = null;
    const refresh = () =>
    {
        const source = getSource();
        if (source !== loadedSource)
        {
            loadedSource = source;
            image = null;
            if (source)
            {
                const next = new Image();
                next.onload = () =>
                {
                    if (loadedSource !== source) return;
                    image = next;
                    refresh();
                };
                next.onerror = () => { if (loadedSource === source) refreshState(false); };
                next.src = source;
            }
        }
        refreshState(true);
    };
    const overflow = () =>
    {
        if (!image || !preview.clientWidth || !preview.clientHeight) return { x: 0, y: 0 };
        const scale = Math.max(preview.clientWidth / image.naturalWidth, preview.clientHeight / image.naturalHeight);
        return {
            x: Math.max(0, image.naturalWidth * scale - preview.clientWidth),
            y: Math.max(0, image.naturalHeight * scale - preview.clientHeight)
        };
    };
    const refreshState = () =>
    {
        const extra = overflow();
        const movable = extra.x > 1 || extra.y > 1;
        preview.classList.toggle('cover-positionable', movable);
        preview.tabIndex = movable ? 0 : -1;
        if (resetButton) resetButton.hidden = !movable;
    };
    preview.addEventListener('pointerdown', event =>
    {
        const extra = overflow();
        if (event.button !== 0 || (!extra.x && !extra.y)) return;
        drag = { x: event.clientX, y: event.clientY, position: normalizeProjectCoverPosition(getPosition()), extra };
        preview.setPointerCapture(event.pointerId);
        preview.classList.add('is-dragging');
        event.preventDefault();
    });
    preview.addEventListener('pointermove', event =>
    {
        if (!drag) return;
        const next = {
            x: drag.extra.x ? drag.position.x - (event.clientX - drag.x) / drag.extra.x * 100 : 50,
            y: drag.extra.y ? drag.position.y - (event.clientY - drag.y) / drag.extra.y * 100 : 50
        };
        onChange(normalizeProjectCoverPosition(next));
    });
    const endDrag = () =>
    {
        drag = null;
        preview.classList.remove('is-dragging');
    };
    preview.addEventListener('pointerup', endDrag);
    preview.addEventListener('pointercancel', endDrag);
    preview.addEventListener('keydown', event =>
    {
        const extra = overflow();
        const delta = event.shiftKey ? 1 : 5;
        const position = normalizeProjectCoverPosition(getPosition());
        if (event.key === 'ArrowLeft' && extra.x) position.x += delta;
        else if (event.key === 'ArrowRight' && extra.x) position.x -= delta;
        else if (event.key === 'ArrowUp' && extra.y) position.y += delta;
        else if (event.key === 'ArrowDown' && extra.y) position.y -= delta;
        else return;
        event.preventDefault();
        onChange(normalizeProjectCoverPosition(position));
    });
    resetButton?.addEventListener('click', () => onChange({ x: 50, y: 50 }));
    const observer = new ResizeObserver(refresh);
    observer.observe(preview);
    refresh();
    return refresh;
}

function setProjectCover(
    projectId,
    coverStyle,
    selection = {},
    { changes = null } = {}
)
{
    const project =
        sampleData.projects.find(
            item =>
                item.id === projectId
        );

    if (
        !project
        || !isProjectCoverStyle(
            coverStyle
        )
    )
    {
        return false;
    }

    if (coverStyle === 'photo')
    {
        const photo = selection.photoId
            ? getPhoto(selection.photoId, { projectId })
            : null;
        if (selection.photoId && !photo) return false;
        const src = selection.coverImageSrc || selection.imageSrc || photo?.src || '';
        if (!src) return false;
        project.coverPhotoId = photo?.id || '';
        project.coverImageSrc = src;
    }
    else
    {
        project.coverPhotoId = '';
        project.coverImageSrc = '';
    }

    project.cover =
        coverStyle;
    project.coverPosition = normalizeProjectCoverPosition(selection.position);

    touchProjectModified(project, ['projects'], changes);

    return true;
}

function commitProjectCoverSelection(projectId, selection, options = {})
{
    if (selection.uploadDraft)
    {
        if (!photoUploadDraftIsValid(selection.uploadDraft) || !selection.coverImageSrc
            || !sampleData.projects.some(project => project.id === projectId)) return false;
        if (selection.addToAlbums)
        {
            const photo = createMediaFromPhotoUpload({
                projectId, draft: selection.uploadDraft, idPrefix: 'project-cover-photo'
            });
            return Boolean(photo && setProjectCover(projectId, 'photo', { photoId: photo.id, coverImageSrc: selection.coverImageSrc, position: selection.position }, options));
        }
        return setProjectCover(projectId, 'photo', { coverImageSrc: selection.coverImageSrc, position: selection.position }, options);
    }
    return setProjectCover(projectId, 'photo', selection, options);
}

function openProjectCoverPhotoPicker(projectId, { onSelect, nested = false, selection = null } = {})
{
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project || typeof onSelect !== 'function') return;
    let chosen = selection ? {
        ...selection, position: normalizeProjectCoverPosition(selection.position)
    } : {
        photoId: project.coverPhotoId || '', imageSrc: project.coverImageSrc || '',
        position: normalizeProjectCoverPosition(project.coverPosition)
    };
    let query = '';
    let uploadRequest = 0;
    const photos = () => sampleData.media.filter(media =>
        media.projectId === projectId && media.kind === 'photo' && media.src);
    let verifiedSource = '';
    let preparing = false;
    const originalSource = () => chosen.uploadDraft?.src
        || (chosen.photoId ? getPhoto(chosen.photoId, { projectId })?.src : '')
        || chosen.coverImageSrc || chosen.imageSrc || '';
    const source = () => verifiedSource;
    const renderGrid = () =>
    {
        const matches = photos().filter(photo =>
            `${photoDisplayTitle(photo)} ${photo.title || ''} ${photo.filename || ''}`
                .toLocaleLowerCase().includes(query.toLocaleLowerCase()));
        return matches.length ? matches.map(photo => {
            const title = photoDisplayTitle(photo);
            return `
            <button type="button" class="project-cover-photo-item" data-cover-photo-id="${escapeHtml(photo.id)}"
                aria-pressed="${String(chosen.photoId === photo.id && !chosen.uploadDraft)}"
                title="${escapeHtml(title)}">
                ${renderPhotoThumbnail(photo, { label: title })}
                <span>${escapeHtml(title)}</span>
            </button>`;
        }).join('') : `<p class="project-cover-photo-empty">${escapeHtml(i18nT(query ? 'projects:coverPicker.noMatches' : 'projects:coverPicker.empty'))}</p>`;
    };

    const text = key => escapeHtml(i18nT(`projects:${key}`));
    (nested ? openNestedModal : openModal)(`<div class="modal project-cover-photo-modal" role="dialog" aria-modal="true" aria-labelledby="coverPhotoPickerTitle">
        <div class="modal-header"><div><h2 id="coverPhotoPickerTitle">${text('coverPicker.title')}</h2><p>${text('coverPicker.description')}</p></div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="project-cover-photo-body">
            <div class="project-cover-photo-preview-pane">
                <div class="project-cover-photo-preview-wrap">
                    <div class="project-cover-preview project-cover-photo-preview" data-cover-photo-preview role="group" aria-label="${text('cover.positionHint')}"></div>
                    <button class="project-cover-reset" type="button" data-cover-photo-reset hidden>${text('cover.resetPosition')}</button>
                </div>
            </div>
            <div class="project-cover-photo-library">
                <div class="project-cover-photo-toolbar">
                    <div class="app-search-field project-cover-photo-search">${icon.search}<input id="coverPhotoSearch" data-cover-photo-search type="search" placeholder="${text('coverPicker.search')}" aria-label="${text('coverPicker.search')}" autocomplete="off"></div>
                    <button type="button" class="button secondary project-cover-photo-upload" data-cover-photo-upload>${icon.plus} ${text('coverPicker.upload')}</button>
                </div>
                <div class="project-cover-photo-grid" data-cover-photo-grid>${renderGrid()}</div>
                <input data-cover-photo-file type="file" accept="${PHOTO_UPLOAD_ALLOWED_TYPES.join(',')}" hidden>
                <label class="project-cover-photo-albums" data-cover-photo-albums hidden><input type="checkbox" data-cover-photo-add-albums> ${text('coverPicker.addToAlbums')}</label>
                <p class="project-cover-photo-error" data-cover-photo-error role="alert" hidden></p>
            </div>
        </div>
        <div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="button" data-cover-photo-confirm>${text('coverPicker.use')}</button></div>
    </div>`);

    const modal = modalBackdrop.querySelector('.project-cover-photo-modal');
    const grid = modal.querySelector('[data-cover-photo-grid]');
    const preview = modal.querySelector('[data-cover-photo-preview]');
    const albumsChoice = modal.querySelector('[data-cover-photo-albums]');
    const confirm = modal.querySelector('[data-cover-photo-confirm]');
    const error = modal.querySelector('[data-cover-photo-error]');
    const positioner = bindProjectCoverPositioner(preview, {
        getSource: source,
        getPosition: () => chosen.position,
        onChange: position =>
        {
            chosen.position = position;
            updateProjectCoverPreview(preview, 'photo', source(), position);
        },
        resetButton: modal.querySelector('[data-cover-photo-reset]')
    });
    const refresh = () =>
    {
        grid.innerHTML = renderGrid();
        updateProjectCoverPreview(preview, 'photo', source(), chosen.position);
        positioner();
        albumsChoice.hidden = !chosen.uploadDraft;
        modal.querySelector('[data-cover-photo-add-albums]').checked = Boolean(chosen.addToAlbums);
        confirm.disabled = preparing || !verifiedSource;
    };
    modal.querySelector('[data-cover-photo-search]').addEventListener('input', event =>
    {
        query = event.target.value;
        grid.innerHTML = renderGrid();
    });
    const verifyChoice = async () =>
    {
        const request = ++uploadRequest;
        preparing = true;
        verifiedSource = '';
        error.hidden = true;
        refresh();
        const candidate = originalSource();
        if (!candidate)
        {
            preparing = false;
            refresh();
            return;
        }
        try
        {
            if (chosen.photoId && !getPhoto(chosen.photoId, { projectId }))
                throw new Error('cover-unavailable');
            const prepared = await prepareProjectCoverImage(candidate);
            if (!modal.isConnected || request !== uploadRequest) return;
            chosen.coverImageSrc = prepared;
            verifiedSource = prepared;
        }
        catch (failure)
        {
            if (!modal.isConnected || request !== uploadRequest) return;
            error.textContent = projectCoverValidationMessage(failure);
            error.hidden = false;
        }
        finally
        {
            if (modal.isConnected && request === uploadRequest)
            {
                preparing = false;
                refresh();
            }
        }
    };
    grid.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-cover-photo-id]');
        if (!button) return;
        chosen = { photoId: button.dataset.coverPhotoId, position: { x: 50, y: 50 } };
        verifyChoice();
    });
    const fileInput = modal.querySelector('[data-cover-photo-file]');
    modal.querySelector('[data-cover-photo-upload]').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () =>
    {
        const file = fileInput.files?.[0];
        if (!file) return;
        const request = ++uploadRequest;
        const previousSource = verifiedSource;
        const previousChoice = chosen;
        preparing = true;
        verifiedSource = '';
        error.hidden = true;
        refresh();
        try
        {
            const draft = await createPhotoUploadDraft(file, { idPrefix: 'project-cover-draft' });
            if (!modal.isConnected || request !== uploadRequest) return;
            chosen = { uploadDraft: draft, addToAlbums: false, position: { x: 50, y: 50 } };
            verifyChoice();
        }
        catch (_error)
        {
            if (!modal.isConnected || request !== uploadRequest) return;
            preparing = false;
            chosen = previousChoice;
            verifiedSource = previousSource;
            error.textContent = !PHOTO_UPLOAD_ALLOWED_TYPES.includes(file.type)
                || file.size > PHOTO_UPLOAD_MAX_BYTES
                ? i18nT('projects:cover.invalidFile')
                : projectCoverValidationMessage(_error);
            error.hidden = false;
            refresh();
        }
        fileInput.value = '';
    });
    modal.querySelector('[data-cover-photo-add-albums]').addEventListener('change', event =>
    {
        chosen.addToAlbums = event.target.checked;
    });
    confirm.addEventListener('click', () =>
    {
        if (preparing || !verifiedSource) return;
        closeModal();
        onSelect({ ...chosen, coverImageSrc: verifiedSource });
    });
    verifyChoice();
}
