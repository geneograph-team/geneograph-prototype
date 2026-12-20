// HTML escaping, small text helpers, and the rich-text toolbar, delta rendering and normalization.

// Live editor state for the Notes editor and the canvas rich-text cards.
const notesRichTextRuntime = {
    content: null,
    historyCleanup: null,
    instance:
        null,

    noteId:
        '',

    toolbarElement:
        null,

    editorElement:
        null,

    fallbackElement:
        null,

    textChangeHandler:
        null,

    selectionChangeHandler:
        null,

    lastSelection:
        null,

    initializing:
        false,

    fallbackActive:
        false,

    fallbackToastShown:
        false
};

const geneoRichTextRuntime = {
    nodeId: '',

    instances: {
        canvas: null,
        inspector: null
    },

    textChangeHandlers: {
        canvas: null,
        inspector: null
    },

    fallbackElements: {
        canvas: null,
        inspector: null
    },

    outsidePointerHandler: null,
    keydownHandler: null,

    draftDelta: null,
    draftText: '',

    toolbarRange: { index: 0, length: 0 },

    syncing: false,
    fallbackActive: false
};

function escapeHtml(value)
{
    return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll('\'','&#039;');
}
function capitalize(value)
{
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizeCentralNoteIdArray(
    value
)
{
    if (!Array.isArray(value))
    {
        return [];
    }

    return [
        ...new Set(
            value
                .map(item =>
                    String(
                        item || ''
                    ).trim()
                )
                .filter(Boolean)
        )
    ];
}

// Line spacing as a paragraph format of every Quill editor and reader.
if (typeof window !== 'undefined' && typeof window.Quill === 'function')
{
    const { ClassAttributor, Scope } = window.Quill.import('parchment');
    window.Quill.register('formats/lineHeight', new ClassAttributor('lineHeight', 'ql-line-height',
        { scope: Scope.BLOCK, whitelist: richTextLineHeights() }));
}

function renderRichTextToolbar({
    id,
    className = '',
    ariaLabel = i18nT('shared:richText.textFormatting'),
    historyControls = false,
    moreControl = false
} = {})
{
    const richTextLabel = key => escapeHtml(i18nT('shared:richText.' + key));

    const resolvedId =
        String(
            id || 'richTextToolbar'
        );

    const classes = [
        'rich-text-toolbar',
        className
    ]
        .filter(Boolean)
        .join(' ');

    return `
        <div
          class="${escapeHtml(classes)}"
          id="${escapeHtml(resolvedId)}"
          role="toolbar"
          aria-label="${escapeHtml(
                ariaLabel
            )}">

          ${historyControls ? `<span class="ql-formats notes-history-controls"><button type="button" data-notes-history="undo" aria-label="${richTextLabel('undo')}" title="${richTextLabel('undo')}" disabled>${icon.undo}</button><button type="button" data-notes-history="redo" aria-label="${richTextLabel('redo')}" title="${richTextLabel('redo')}" disabled>${icon.redo}</button></span>` : ''}
          <span class="ql-formats">
            <select
              class="ql-header"
              aria-label="${richTextLabel('textStyle')}"
              title="${richTextLabel('textStyle')}">
              <option value="" selected>
                ${richTextLabel('normal')}
              </option>

              <option value="2">
                ${richTextLabel('heading2')}
              </option>

              <option value="3">
                ${richTextLabel('heading3')}
              </option>
            </select>

            <select
              class="ql-size"
              aria-label="${richTextLabel('fontSize')}"
              title="${richTextLabel('fontSize')}">
              <option value="small">
                ${richTextLabel('small')}
              </option>

              <option value="" selected>
                ${richTextLabel('medium')}
              </option>

              <option value="large">
                ${richTextLabel('large')}
              </option>

              <option value="huge">
                ${richTextLabel('huge')}
              </option>
            </select>
          </span>

          <span class="ql-formats">
            <button
              class="ql-bold"
              type="button"
              aria-label="${richTextLabel('bold')}"
              title="${richTextLabel('bold')}">
            </button>

            <button
              class="ql-italic"
              type="button"
              aria-label="${richTextLabel('italic')}"
              title="${richTextLabel('italic')}">
            </button>

            <button
              class="ql-underline"
              type="button"
              aria-label="${richTextLabel('underline')}"
              title="${richTextLabel('underline')}">
            </button>

            <button
              class="ql-strike"
              type="button"
              aria-label="${richTextLabel('strikethrough')}"
              title="${richTextLabel('strikethrough')}">
            </button>
          </span>

          <span class="ql-formats">
            <select
              class="ql-color"
              aria-label="${richTextLabel('textColor')}"
              title="${richTextLabel('textColor')}">
            </select>

            <select
              class="ql-background"
              aria-label="${richTextLabel('highlightColor')}"
              title="${richTextLabel('highlightColor')}">
            </select>
          </span>

          <span class="ql-formats">
            <button
              class="ql-list"
              type="button"
              value="bullet"
              aria-label="${richTextLabel('bulletedList')}"
              title="${richTextLabel('bulletedList')}">
            </button>

            <button
              class="ql-list"
              type="button"
              value="ordered"
              aria-label="${richTextLabel('numberedList')}"
              title="${richTextLabel('numberedList')}">
            </button>

            <button
              class="ql-indent"
              type="button"
              value="-1"
              aria-label="${richTextLabel('decreaseIndent')}"
              title="${richTextLabel('decreaseIndent')}">
            </button>

            <button
              class="ql-indent"
              type="button"
              value="+1"
              aria-label="${richTextLabel('increaseIndent')}"
              title="${richTextLabel('increaseIndent')}">
            </button>
          </span>

          <span class="ql-formats">
            <select
              class="ql-align"
              aria-label="${richTextLabel('alignment')}"
              title="${richTextLabel('alignment')}">
            </select>

            <select
              class="ql-lineHeight"
              aria-label="${richTextLabel('lineSpacing')}"
              title="${richTextLabel('lineSpacing')}">
              <option value="" selected>${richTextLabel('lineSpacingDefault')}</option>
              ${richTextLineHeights().map(value => `<option value="${value}">${escapeHtml(i18nFormatNumber(value))}</option>`).join('')}
            </select>
          </span>

          <span class="ql-formats">
            <button
              class="ql-blockquote"
              type="button"
              aria-label="${richTextLabel('blockQuote')}"
              title="${richTextLabel('blockQuote')}">
            </button>

            <button
              class="ql-link"
              type="button"
              aria-label="${richTextLabel('link')}"
              title="${richTextLabel('link')}">
            </button>

            <button
              class="ql-clean"
              type="button"
              aria-label="${richTextLabel('clearFormatting')}"
              title="${richTextLabel('clearFormatting')}">
            </button>
          </span>
          ${moreControl ? `<button type="button" class="rich-text-more" data-rich-text-more aria-expanded="false" aria-label="${richTextLabel('moreFormatting')}" title="${richTextLabel('moreFormatting')}">${icon.more}</button>` : ''}
        </div>
      `;
}

function richTextSafeLinkUrl(
    value
)
{
    const raw =
        String(value || '').trim();

    if (!raw)
    {
        return '';
    }

    try
    {
        const url =
            new URL(
                raw,
                window.location.href
            );

        if (
            ![
                'http:',
                'https:',
                'mailto:'
            ].includes(url.protocol)
        )
        {
            return '';
        }

        return url.href;
    }
    catch
    {
        return '';
    }
}

// An address typed without a scheme opens as a website, not as a page of this app.
function richTextLinkUrl(value)
{
    const url = String(value || '').trim();
    return !url || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url) ? url : `https://${url.replace(/^\/+/, '')}`;
}

// Splits plain text into runs, with each web address as its own link.
function richTextLinkedRuns(text)
{
    const runs = [];
    let end = 0;
    for (const match of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"]+/gi))
    {
        let address = match[0].replace(/[.,;:!?'»”’]+$/, '');
        if (address.endsWith(')') && !address.includes('(')) address = address.slice(0, -1);
        if (!richTextSafeLinkUrl(richTextLinkUrl(address))) continue;
        if (match.index > end) runs.push({ insert: text.slice(end, match.index) });
        runs.push({ insert: address, link: richTextLinkUrl(address) });
        end = match.index + address.length;
    }
    if (end < text.length) runs.push({ insert: text.slice(end) });
    return runs;
}

function linkRichTextAddresses(ops)
{
    return ops.flatMap(operation =>
    {
        if (typeof operation.insert !== 'string' || operation.attributes?.link) return [operation];
        return richTextLinkedRuns(operation.insert).map(({ insert, link }) =>
        {
            const attributes = { ...operation.attributes, ...(link ? { link } : {}) };
            return Object.keys(attributes).length ? { insert, attributes } : { insert };
        });
    });
}

// Web addresses in pasted text become links.
function linkPastedRichTextAddresses(instance)
{
    const convert = instance.clipboard.convert.bind(instance.clipboard);
    instance.clipboard.convert = (...args) =>
    {
        const pasted = convert(...args);
        pasted.ops = linkRichTextAddresses(pasted.ops);
        return pasted;
    };
}

function renderRichTextInline(
    value,
    attributes = {}
)
{
    let html =
        escapeHtml(
            String(value || '')
        );

    if (attributes.bold === true)
    {
        html =
            `<strong>${html}</strong>`;
    }

    if (attributes.italic === true)
    {
        html =
            `<em>${html}</em>`;
    }

    if (
        attributes.underline
          === true
    )
    {
        html =
            `<u>${html}</u>`;
    }

    if (
        attributes.strike
          === true
    )
    {
        html =
            `<s>${html}</s>`;
    }

    const classes = [];

    const size =
        normalizeRichTextSize(
            attributes.size
        );

    if (size)
    {
        classes.push(
            `rich-text-size-${size}`
        );
    }

    const styles = [];

    const color =
        normalizeRichTextColor(
            attributes.color
        );

    if (color)
    {
        styles.push(
            `color:${color}`
        );
    }

    const background =
        normalizeRichTextColor(
            attributes.background
        );

    if (background)
    {
        styles.push(
            `background-color:${background}`
        );
    }

    if (
        classes.length
        || styles.length
    )
    {
        const classAttribute =
            classes.length
                ? ` class="${escapeHtml(
                    classes.join(' ')
                )}"`
                : '';

        const styleAttribute =
            styles.length
                ? ` style="${escapeHtml(
                    styles.join(';')
                )}"`
                : '';

        html =
            `<span${classAttribute}${styleAttribute}>${html}</span>`;
    }

    const href =
        richTextSafeLinkUrl(
            attributes.link
        );

    if (href)
    {
        html = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${html}</a>`;
    }

    return html;
}

function renderPlainRichTextHtml(
    value
)
{
    return String(value || '')
        .split(/\r?\n/)
        .map(line => `
          <p>
            ${
                line
                    ? escapeHtml(line)
                    : '<br>'
            }
          </p>
        `)
        .join('');
}

function richTextBlockClassNames(
    attributes = {}
)
{
    const classes = [];

    const alignment =
        normalizeRichTextAlignment(
            attributes.align
        );

    if (alignment)
    {
        classes.push(
            `rich-text-align-${alignment}`
        );
    }

    const indent =
        normalizeRichTextIndent(
            attributes.indent
        );

    if (indent)
    {
        classes.push(
            `rich-text-indent-${indent}`
        );
    }

    const lineHeight =
        normalizeRichTextLineHeight(
            attributes.lineHeight
        );

    if (lineHeight)
    {
        classes.push(
            `rich-text-line-height-${lineHeight}`
        );
    }

    return classes;
}

function richTextBlockClassAttribute(
    attributes = {}
)
{
    const classes =
        richTextBlockClassNames(
            attributes
        );

    return classes.length
        ? ` class="${escapeHtml(
            classes.join(' ')
        )}"`
        : '';
}

function renderRichTextDeltaHtml(
    value,
    fallbackText = ''
)
{
    const delta =
        normalizeRichTextDelta(
            value
        );

    if (!delta)
    {
        return (
            renderPlainRichTextHtml(
                fallbackText
            )
        );
    }

    const lines = [];
    let fragments = [];

    delta.ops.forEach(operation =>
    {
        const attributes =
            operation.attributes || {};

        const parts =
            operation.insert.split('\n');

        parts.forEach(
            (part, index) =>
            {
                if (part)
                {
                    fragments.push(
                        renderRichTextInline(
                            part,
                            attributes
                        )
                    );
                }

                if (
                    index
              < parts.length - 1
                )
                {
                    lines.push({
                        html:
                  fragments.join(''),

                        attributes: {
                            header:
                    attributes.header,

                            list:
                    attributes.list,

                            blockquote:
                    attributes.blockquote,

                            align:
                    attributes.align,

                            indent:
                    attributes.indent,

                            lineHeight:
                    attributes.lineHeight
                        }
                    });

                    fragments = [];
                }
            }
        );
    });

    if (fragments.length)
    {
        lines.push({
            html:
            fragments.join(''),

            attributes: {}
        });
    }

    if (!lines.length)
    {
        return (
            renderPlainRichTextHtml(
                fallbackText
            )
        );
    }

    let html = '';
    let activeList = null;
    let listItems = [];

    const flushList = () =>
    {
        if (!activeList)
        {
            return;
        }

        const tag =
            activeList === 'ordered'
                ? 'ol'
                : 'ul';

        html += `
          <${tag}>
            ${listItems.join('')}
          </${tag}>
        `;

        activeList = null;
        listItems = [];
    };

    lines.forEach(line =>
    {
        const content =
            line.html || '<br>';

        const attributes =
            line.attributes || {};

        const classAttribute =
            richTextBlockClassAttribute(
                attributes
            );

        if (attributes.list)
        {
            if (
                activeList
            && activeList
              !== attributes.list
            )
            {
                flushList();
            }

            activeList =
                attributes.list;

            listItems.push(
                `<li${classAttribute}>${content}</li>`
            );

            return;
        }

        flushList();

        if (attributes.header === 2)
        {
            html +=
                `<h2${classAttribute}>${content}</h2>`;

            return;
        }

        if (attributes.header === 3)
        {
            html +=
                `<h3${classAttribute}>${content}</h3>`;

            return;
        }

        if (
            attributes.blockquote
            === true
        )
        {
            html +=
                `<blockquote${classAttribute}>${content}</blockquote>`;

            return;
        }

        html +=
            `<p${classAttribute}>${content}</p>`;
    });

    flushList();

    return html;
}

function richTextDeltasEqual(
    first,
    second
)
{
    const comparableOps = value =>
    {
        const delta = normalizeRichTextDelta(value);
        if (!delta) return null;
        const ops = [];
        for (const operation of delta.ops)
        {
            const previous = ops[ops.length - 1];
            if (previous && JSON.stringify(previous.attributes || null) === JSON.stringify(operation.attributes || null))
            {
                previous.insert += operation.insert;
            }
            else
            {
                ops.push({ ...operation });
            }
        }
        return ops;
    };
    return JSON.stringify(comparableOps(first)) === JSON.stringify(comparableOps(second));
}

function normalizeRichTextColor(
    value
)
{
    const color =
        String(value || '')
            .trim()
            .toLowerCase();

    /*
       * Quill Snow's built-in color palettes
       * use hexadecimal CSS colors.
       */
    return (
        /^#[0-9a-f]{3}$/.test(color)
        || /^#[0-9a-f]{6}$/.test(color)
    )
        ? color
        : '';
}

function normalizeRichTextSize(
    value
)
{
    return [
        'small',
        'large',
        'huge'
    ].includes(value)
        ? value
        : '';
}

function normalizeRichTextAlignment(
    value
)
{
    return [
        'center',
        'right',
        'justify'
    ].includes(value)
        ? value
        : '';
}

// Line spacing choices; a paragraph without one keeps the spacing of the view it is shown in.
function richTextLineHeights()
{
    return ['1', '1.15', '1.5', '2'];
}

function normalizeRichTextLineHeight(value)
{
    return richTextLineHeights().includes(value) ? value : '';
}

function normalizeRichTextIndent(
    value
)
{
    const indent =
        Number(value);

    return (
        Number.isInteger(indent)
        && indent >= 1
        && indent <= 8
    )
        ? indent
        : 0;
}

function normalizeRichTextDelta(
    value
)
{
    if (
        !value
        || typeof value
          !== 'object'
        || !Array.isArray(
            value.ops
        )
    )
    {
        return null;
    }

    const normalizedOps =
        value.ops
            .map(operation =>
            {
                if (
                    !operation
              || typeof operation
                !== 'object'
              || typeof operation.insert
                !== 'string'
              || operation.insert
                === ''
                )
                {
                    return null;
                }

                const normalized = {
                    insert:
                operation.insert
                };

                const sourceAttributes =
                    operation.attributes
              && typeof operation.attributes
                === 'object'
                        ? operation.attributes
                        : null;

                if (!sourceAttributes)
                {
                    return normalized;
                }

                const attributes = {};

                if (
                    sourceAttributes.bold
                === true
                )
                {
                    attributes.bold =
                        true;
                }

                if (
                    sourceAttributes.italic
                === true
                )
                {
                    attributes.italic =
                        true;
                }

                if (
                    sourceAttributes.underline
                === true
                )
                {
                    attributes.underline =
                        true;
                }

                if (
                    sourceAttributes.strike
                === true
                )
                {
                    attributes.strike =
                        true;
                }

                const textColor =
                    normalizeRichTextColor(
                        sourceAttributes.color
                    );

                if (textColor)
                {
                    attributes.color =
                        textColor;
                }

                const backgroundColor =
                    normalizeRichTextColor(
                        sourceAttributes
                            .background
                    );

                if (backgroundColor)
                {
                    attributes.background =
                        backgroundColor;
                }

                const size =
                    normalizeRichTextSize(
                        sourceAttributes.size
                    );

                if (size)
                {
                    attributes.size =
                        size;
                }

                if (
                    sourceAttributes.blockquote
                === true
                )
                {
                    attributes.blockquote =
                        true;
                }

                if (
                    sourceAttributes.header
                === 2
              || sourceAttributes.header
                === 3
                )
                {
                    attributes.header =
                        sourceAttributes.header;
                }

                if (
                    sourceAttributes.list
                === 'bullet'
              || sourceAttributes.list
                === 'ordered'
                )
                {
                    attributes.list =
                        sourceAttributes.list;
                }

                const alignment =
                    normalizeRichTextAlignment(
                        sourceAttributes.align
                    );

                if (alignment)
                {
                    attributes.align =
                        alignment;
                }

                const indent =
                    normalizeRichTextIndent(
                        sourceAttributes.indent
                    );

                if (indent)
                {
                    attributes.indent =
                        indent;
                }

                const lineHeight =
                    normalizeRichTextLineHeight(
                        sourceAttributes.lineHeight
                    );

                if (lineHeight)
                {
                    attributes.lineHeight =
                        lineHeight;
                }

                if (
                    typeof sourceAttributes.link
                === 'string'
              && sourceAttributes.link.trim()
                )
                {
                    attributes.link =
                        sourceAttributes.link
                            .trim();
                }

                if (
                    Object.keys(
                        attributes
                    ).length
                )
                {
                    normalized.attributes =
                        attributes;
                }

                return normalized;
            })
            .filter(Boolean);

    return {
        ops:
          normalizedOps
    };
}

function cloneRichTextDelta(
    value
)
{
    return normalizeRichTextDelta(
        value
    );
}

function plainTextFromRichTextDelta(
    value
)
{
    const delta =
        normalizeRichTextDelta(
            value
        );

    if (!delta)
    {
        return '';
    }

    const text =
        delta.ops
            .map(operation =>
                operation.insert
            )
            .join('');

    return text.endsWith('\n')
        ? text.slice(0, -1)
        : text;
}
