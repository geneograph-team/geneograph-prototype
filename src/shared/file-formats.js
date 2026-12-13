// The file formats GeneoGraph recognizes, in one place. `group` says where a format can be
// imported: 'image' (Albums, portraits, covers, boards and Archive) or 'document' (Archive
// and GEDCOM attachments only). Formats without a group are only recognized, so files that
// arrive by name (sample data, GEDCOM links) get the right kind and badge; they cannot be
// imported or previewed. Legacy XLS stays recognized-only (founder decision, #724). The
// `kind` values are the Archive file kinds.
const FILE_FORMATS = Object.freeze([
    { extensions: ['jpg', 'jpeg'], mimeType: 'image/jpeg', kind: 'img', group: 'image' },
    { extensions: ['png'], mimeType: 'image/png', kind: 'img', group: 'image' },
    { extensions: ['webp'], mimeType: 'image/webp', kind: 'img', group: 'image' },
    { extensions: ['pdf'], mimeType: 'application/pdf', kind: 'pdf', group: 'document' },
    { extensions: ['docx'], mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'doc', group: 'document' },
    { extensions: ['txt'], mimeType: 'text/plain', kind: 'doc', group: 'document' },
    { extensions: ['csv'], mimeType: 'text/csv', kind: 'sheet', group: 'document' },
    { extensions: ['xlsx'], mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'sheet', group: 'document' },
    { extensions: ['jpe'], mimeType: 'image/jpeg', kind: 'img' },
    { extensions: ['gif'], mimeType: 'image/gif', kind: 'img' },
    { extensions: ['bmp'], mimeType: 'image/bmp', kind: 'img' },
    { extensions: ['tif', 'tiff'], mimeType: 'image/tiff', kind: 'img' },
    { extensions: ['heic'], mimeType: 'image/heic', kind: 'img' },
    { extensions: ['djvu'], mimeType: 'image/vnd.djvu', kind: 'img' },
    { extensions: ['xls'], kind: 'sheet' },
    { extensions: ['doc'], kind: 'doc' },
    { extensions: ['rtf'], kind: 'doc' },
    { extensions: ['mp3', 'wav', 'm4a'], kind: 'audio' },
    { extensions: ['zip', '7z', 'rar'], kind: 'archive' }
].map(format => Object.freeze({ ...format, extensions: Object.freeze(format.extensions) })));

// Imported photos and Archive files share one size limit per file.
const FILE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;

const fileFormatsByExtension = new Map(FILE_FORMATS.flatMap(format => format.extensions.map(extension => [extension, format])));

function fileFormatExtension(name)
{
    const match = /\.([a-z0-9]{1,8})$/i.exec(String(name || ''));
    return match ? match[1].toLowerCase() : '';
}

// Accepts a file name or a bare extension.
function fileFormatFor(nameOrExtension)
{
    const value = String(nameOrExtension || '').toLowerCase();
    return fileFormatsByExtension.get(value) || fileFormatsByExtension.get(fileFormatExtension(value)) || null;
}

function fileFormatExtensions(group)
{
    return new Set(FILE_FORMATS.filter(format => format.group === group).flatMap(format => format.extensions));
}

function fileFormatMimeTypes(group)
{
    return [...new Set(FILE_FORMATS.filter(format => format.group === group).map(format => format.mimeType))];
}

// Value for a file input's accept attribute.
function fileFormatAccept(...groups)
{
    return FILE_FORMATS.filter(format => groups.includes(format.group))
        .flatMap(format => format.extensions.map(extension => '.' + extension)).join(',');
}
