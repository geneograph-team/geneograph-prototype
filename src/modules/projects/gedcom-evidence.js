// GEDCOM import: imported text, rich-text evidence, citations and place keys.

// Imported HTML is never inserted into a document or passed to Quill's HTML
// clipboard. Only text and a small allowlist of canonical Delta attributes
// are emitted. Decode entities after tokenization, never as executable markup.
function gedcomPlainContent(body)
{
    return { body, ops: null, simplified: false, unsafe: false };
}

function gedcomDecodeHtmlEntities(value, onUnknown)
{
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
        ensp: '\u2002', emsp: '\u2003', ndash: '–', mdash: '—', hellip: '…',
        lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
        bull: '•', copy: '©', reg: '®', trade: '™', euro: '€' };
    let decoder;
    return value.replace(/&(#(?:x[0-9a-f]+|\d+)|[a-z][a-z0-9]*);/gi, (entity, name) =>
    {
        if (name[0] === '#')
        {
            const hex = name[1]?.toLowerCase() === 'x';
            const code = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
            if (code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
                && !(code < 32 && ![9, 10, 13].includes(code))) return String.fromCodePoint(code);
            onUnknown();
            return '\ufffd';
        }
        if (Object.hasOwn(named, name)) return named[name];
        // Decode only this isolated, syntactically checked entity, not HTML.
        if (typeof document !== 'undefined' && typeof document.createElement === 'function')
        {
            decoder ||= document.createElement('textarea');
            decoder.innerHTML = entity;
            if (decoder.value !== entity) return decoder.value;
        }
        onUnknown();
        return entity;
    });
}

function gedcomSafeHtmlLink(value)
{
    if (!value || /[\s\u0000-\u001f\u007f]/.test(value)) return '';
    try
    {
        const url = new URL(value);
        return ['https:', 'http:', 'mailto:'].includes(url.protocol) && !url.username && !url.password ? value : '';
    }
    catch { return ''; }
}

// Some MyHeritage source excerpts encode an entire HTML fragment more than
// once, e.g. &amp;lt;br&amp;gt;. Recognize clear escaped formatting only in
// evidence fields. Keep unknown placeholders encoded until the text decoder
// runs, so they remain literal text rather than becoming discarded tags.
// Never send the restored markup to a DOM or execute it.
function gedcomUnwrapEvidenceMarkup(value)
{
    if (!/&(?:amp;){0,3}lt;/i.test(value)) return value;
    const normalized = value.replace(/&(?:amp;){1,3}(?=(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&');
    const breaks = /&lt;(?:br|hr)\s*\/?\s*&gt;/i;
    // Avoid scanning a potentially large excerpt once per unmatched start tag.
    // A matching closing tag is sufficient to identify an escaped fragment.
    const openTags = /&lt;(p|div|span|b|strong|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font)(?=[\s&])/gi;
    const closeTags = new Set([...normalized.matchAll(/&lt;\/([a-z][a-z0-9]*)\s*&gt;/gi)].map(match => match[1].toLowerCase()));
    if (!breaks.test(normalized) && ![...normalized.matchAll(openTags)].some(match => closeTags.has(match[1].toLowerCase())))
        return value;
    const tags = /&lt;(\/?(?:p|div|span|b|strong|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font|html|body|tbody|thead|tfoot|br|hr|img|script|style|iframe|object|embed|svg|math|link|meta|video|audio|input|form|template|head|noscript|source|wbr|area|base|col|param)(?=[\s/&])(?:(?!&lt;|&gt;)[^<>]){0,8192})&gt;/gi;
    return normalized.replace(tags, (_, tag) => '<' + tag
        .replace(/&quot;|&#34;|&#x22;/gi, '"').replace(/&apos;|&#39;|&#x27;/gi, "'") + '>');
}

function gedcomRichContent(value)
{
    // Treat comparisons, unknown angle-bracket placeholders and unmatched
    // inline examples as literal plain text, not as a markup document.
    const opening = /<(p|div|span|strong|b|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font)(?=[\s>])/i;
    const closing = /<\/(?:p|div|span|strong|b|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font)\s*>/i;
    const blockStart = /^\s*<(?:p|div|ul|ol|li|blockquote|h[1-6]|table|pre|html|body)(?=[\s>])/i;
    const special = /<(?:br|hr|img|script|style|iframe|object|embed|svg|math|link|meta|video|audio|input|form|template)(?=[\s/>])/i;
    if (!(opening.test(value) && closing.test(value)) && !blockStart.test(value) && !special.test(value))
        return gedcomPlainContent(value);

    const inline = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline',
        s: 'strike', strike: 'strike', del: 'strike' };
    const blocks = new Set(['p', 'div', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'ul', 'ol', 'table', 'tr', 'td', 'th', 'pre']);
    const wrappers = new Set(['span', 'a', 'font', 'html', 'body', 'tbody', 'thead', 'tfoot']);
    const suppressed = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math', 'template',
        'video', 'audio', 'head', 'noscript']);
    const voidTags = new Set(['br', 'hr', 'img', 'embed', 'link', 'meta', 'input', 'source', 'wbr', 'area', 'base', 'col', 'param']);
    const stack = [], lines = [];
    let current = [], pendingSpace = false, simplified = false, unsafe = false, ignored = null;
    const mark = () => { simplified = true; };
    const markUnsafe = () => { unsafe = true; };
    const attrsEqual = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
    const append = (insert, attributes = {}) =>
    {
        if (!insert) return;
        const last = current.at(-1);
        if (last && attrsEqual(last.attributes, attributes)) last.insert += insert;
        else current.push(Object.keys(attributes).length ? { insert, attributes } : { insert });
    };
    const lineAttributes = () =>
    {
        const result = {};
        const list = stack.filter(frame => ['ul', 'ol'].includes(frame.tag));
        if (stack.some(frame => frame.tag === 'li') && list.length)
        {
            result.list = list.at(-1).tag === 'ol' ? 'ordered' : 'bullet';
            if (list.length > 1) result.indent = Math.min(8, list.length - 1);
            if (list.length > 9) mark();
        }
        else if (stack.some(frame => frame.tag === 'blockquote')) result.blockquote = true;
        else
        {
            const heading = stack.findLast(frame => /^h[1-6]$/.test(frame.tag));
            if (heading) result.header = heading.tag === 'h1' || heading.tag === 'h2' ? 2 : 3;
        }
        return result;
    };
    const flush = (force = false) =>
    {
        if (current.length || force) lines.push({ ops: current, attributes: lineAttributes() });
        current = [];
        pendingSpace = false;
    };
    const text = raw =>
    {
        if (!raw || ignored) return;
        if (/<\/?(?:p|div|span|strong|b|i|em|u|a|li|ul|ol|br|script|style|iframe|img)(?=[\s/>])/i.test(raw)) mark();
        const decoded = gedcomDecodeHtmlEntities(raw, mark).replace(/\u00a0/g, ' ');
        const attributes = Object.assign({}, ...stack.map(frame => frame.attributes));
        if (stack.some(frame => frame.tag === 'pre'))
        {
            const parts = decoded.replace(/\r\n?/g, '\n').split('\n');
            for (const [index, part] of parts.entries())
            {
                if (index) flush(true);
                append(part, attributes);
            }
            return;
        }
        const collapsed = decoded.replace(/[ \t\r\n\f]+/g, ' ');
        const trimmed = collapsed.trim();
        if (trimmed)
        {
            if (current.length && (pendingSpace || collapsed.startsWith(' '))) append(' ', attributes);
            append(trimmed, attributes);
            pendingSpace = collapsed.endsWith(' ');
        }
        else if (collapsed && current.length) pendingSpace = true;
    };
    const readAttributes = raw =>
    {
        const attributes = new Map();
        for (const match of raw.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
            attributes.set(match[1].toLowerCase(), gedcomDecodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '', mark));
        return attributes;
    };
    // The tokenizer is quote-aware; tag payloads are never evaluated.
    const tokens = /<!--[\s\S]*?(?:-->|$)|<!DOCTYPE[^>]*>|<\/?[a-z][\w:-]*(?=[\s/>])(?:"[^"]*"|'[^']*'|[^"'<>])*?>/gi;
    let offset = 0;
    for (const match of value.matchAll(tokens))
    {
        text(value.slice(offset, match.index));
        offset = match.index + match[0].length;
        const raw = match[0];
        if (raw.startsWith('<!')) continue;
        const tagMatch = /^<(\/?)([a-z][\w:-]*)/i.exec(raw);
        const closing = Boolean(tagMatch[1]);
        const tag = tagMatch[2].toLowerCase();
        const rawAttributes = closing ? new Map() : readAttributes(raw.slice(tagMatch[0].length, -1));
        // Presentation metadata is routine; active attributes and external
        // resources are distinct from unsupported document formatting.
        if (!closing && (['script', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'video', 'audio', 'img', 'link', 'input', 'form', 'source', 'base'].includes(tag)
            || [...rawAttributes].some(([name, value]) =>
                /^on/i.test(name) || ['src', 'srcset', 'srcdoc', 'action', 'formaction', 'background', 'xlink:href'].includes(name)
                || name === 'style' && /(?:url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding)/i.test(value))))
            markUnsafe();
        if (ignored)
        {
            if (tag === ignored.tag)
            {
                if (closing && --ignored.depth === 0) ignored = null;
                else if (!closing && !/\/>$/.test(raw)) ignored.depth++;
            }
            continue;
        }
        if (suppressed.has(tag))
        {
            if (!['style', 'head'].includes(tag) && !unsafe) mark();
            if (!closing && !/\/>$/.test(raw)) ignored = { tag, depth: 1 };
            continue;
        }
        if (tag === 'br' || tag === 'hr')
        {
            if (tag === 'hr') mark();
            if (!closing) flush(true);
            continue;
        }
        if (voidTags.has(tag)) continue;
        if (closing)
        {
            const index = stack.findLastIndex(frame => frame.tag === tag);
            if (index < 0) { mark(); continue; }
            if (index !== stack.length - 1) mark();
            if (blocks.has(tag)) flush();
            stack.length = index;
            continue;
        }
        if (blocks.has(tag)) flush();
        if (stack.length >= 64) { mark(); continue; }
        if (!blocks.has(tag) && !wrappers.has(tag) && !Object.hasOwn(inline, tag)) mark();
        if (['table', 'tr', 'td', 'th', 'pre', 'h1', 'h4', 'h5', 'h6'].includes(tag)) mark();
        const attributes = {};
        if (Object.hasOwn(inline, tag)) attributes[inline[tag]] = true;
        for (const [name, attr] of rawAttributes)
        {
            if (name === 'href' && tag === 'a')
            {
                const link = gedcomSafeHtmlLink(attr.trim());
                if (link) attributes.link = link;
                else if (/^(?:javascript|vbscript|data|file|blob):/i.test(attr.replace(/[\s\u0000-\u001f\u007f]/g, '')))
                    markUnsafe();
                else mark();
            }
            else if (name === 'style')
            {
                for (const declaration of attr.split(';'))
                {
                    const colon = declaration.indexOf(':');
                    if (colon < 0) continue;
                    const key = declaration.slice(0, colon).trim().toLowerCase();
                    const val = declaration.slice(colon + 1).trim().toLowerCase();
                    if (key === 'font-weight' && /^(?:bold|[6-9]00)$/.test(val)) attributes.bold = true;
                    else if (key === 'font-style' && /^(?:italic|oblique)$/.test(val)) attributes.italic = true;
                    else if (key === 'text-decoration' || key === 'text-decoration-line')
                    {
                        if (/\bunderline\b/.test(val)) attributes.underline = true;
                        if (/\bline-through\b/.test(val)) attributes.strike = true;
                    }
                }
            }
            // Fonts, alignment, colors, classes, IDs and website metadata
            // are discarded routinely, not reported as research-data loss.
        }
        if (tag === 'a' && !rawAttributes.has('href')) mark();
        if (!/\/>$/.test(raw)) stack.push({ tag, attributes });
    }
    text(value.slice(offset));
    if (stack.length || ignored && !unsafe) mark();
    flush();
    const first = lines.findIndex(line => line.ops.length);
    while (lines.length && !lines.at(-1).ops.length) lines.pop();
    const ops = (first < 0 ? [] : lines.slice(first)).flatMap(line => [...line.ops, Object.keys(line.attributes).length
        ? { insert: '\n', attributes: line.attributes } : { insert: '\n' }]);
    const body = ops.map(op => op.insert).join('').slice(0, -1);
    return { body, ops: ops.some(op => op.attributes) ? ops : null, simplified, unsafe };
}

// MyHeritage writes DSCR as <DSCR><EYES>Gray</EYES><DESCRIPTION>&lt;DESC&gt;…&lt;/DESC&gt;</DESCRIPTION></DSCR>.
// Returns its non-empty fields in recorded order, or null when the value has another form.
function gedcomMyHeritageDescriptionFields(value)
{
    const inner = /^\s*<DSCR>([\s\S]*)<\/DSCR>\s*$/.exec(value)?.[1];
    if (inner === undefined) return null;
    const element = /\s*<([A-Z][A-Z0-9_]*)>([^<]*)<\/\1>\s*/gy;
    const fields = [];
    let end = 0;
    for (const match of inner.matchAll(element))
    {
        end = match.index + match[0].length;
        let text = gedcomDecodeHtmlEntities(match[2], () => {}).replace(/\u00a0/g, ' ');
        if (match[1] === 'DESCRIPTION') text = /^\s*<DESC>([\s\S]*)<\/DESC>\s*$/.exec(text)?.[1] ?? text;
        text = text.trim();
        if (text) fields.push({ tag: match[1], text });
    }
    return end === inner.length ? fields : null;
}

// Plain-only evidence fields cannot store link attributes. Preserve a
// link destination alongside its label when the two are not identical.
function gedcomPlainEvidence(content)
{
    if (!content.ops) return content.body;
    let body = '', link = '', label = '';
    const finishLink = () =>
    {
        if (link && label.trim() !== link) body += ' (' + link + ')';
        link = '';
        label = '';
    };
    for (const operation of content.ops)
    {
        const nextLink = operation.attributes?.link || '';
        if (nextLink !== link) { finishLink(); link = nextLink; }
        body += operation.insert;
        if (link) label += operation.insert;
    }
    finishLink();
    return body.slice(0, -1);
}

// Compose event/citation labels and formatted excerpts without losing the
// final newline carrying Quill's list or heading attribute.
function gedcomJoinContent(parts)
{
    const values = parts.map(part => typeof part === 'string' ? gedcomPlainContent(part) : part)
        .filter(part => part.body.trim());
    const body = values.map(part => part.body).join('\n\n');
    const ops = values.some(part => part.ops) ? values.flatMap((part, index) => [
        ...(part.ops || [{ insert: part.body + '\n' }]),
        ...(index < values.length - 1 ? [{ insert: '\n' }] : [])
    ]) : null;
    return { body, ops, simplified: values.some(part => part.simplified), unsafe: values.some(part => part.unsafe) };
}

// A citation URL is optional. Accept only one unambiguous, explicit HTTP(S)
// destination. Preserve all readable locator text separately, even if it
// contains several URLs or cannot safely be made into a link.
function gedcomInspectCitationUrls(contents)
{
    const candidates = new Set();
    let ambiguous = false;
    let hasUrlEvidence = false;
    const add = value =>
    {
        if (!/^https?:\/\//i.test(value))
        {
            if (/^[a-z][a-z\d+.-]*:/i.test(String(value || '').trim()))
            {
                hasUrlEvidence = true;
                ambiguous = true;
            }
            return;
        }
        hasUrlEvidence = true;
        if (!gedcomSafeHtmlLink(value)) { ambiguous = true; return; }
        try
        {
            const url = new URL(value);
            if (!url.hostname || url.username || url.password) { ambiguous = true; return; }
            candidates.add(value);
        }
        catch { ambiguous = true; }
    };
    for (const content of contents)
    {
        for (const op of content.ops || [])
            if (op.attributes?.link) add(op.attributes.link);
        if (/(?:^|[\s("'\[<])(?:javascript|data|vbscript|ftp|file):[^\s<>"']+/i.test(content.body))
        {
            hasUrlEvidence = true;
            ambiguous = true;
        }
        for (const match of content.body.matchAll(/https?:\/\/[^\s<>"']+/gi))
        {
            hasUrlEvidence = true;
            // Reject substrings inside another URI, token or identifier.
            // An explicit URL must start at a text boundary.
            if (match.index && !/[\s("'\[<]/.test(content.body[match.index - 1]))
            {
                ambiguous = true;
                continue;
            }
            let value = match[0];
            // A URL enclosed in parentheses is a common evidence locator.
            // Do not guess at punctuation or silently truncate URL paths.
            if (content.body[match.index - 1] === '(' && value.endsWith(')')) value = value.slice(0, -1);
            if (/[.,;:!?)]$/.test(value) && content.body.trim() !== value && !candidates.has(value))
                ambiguous = true;
            else add(value);
        }
    }
    return {
        url: !ambiguous && candidates.size === 1 ? candidates.values().next().value : '',
        hasUrlEvidence,
        ambiguous
    };
}

function gedcomCitationUrl(contents)
{
    return gedcomInspectCitationUrls(contents).url;
}

function gedcomWholeNoteUrl(text)
{
    const trimmed = String(text || '').trim();
    if (!trimmed || /[\s\u0000-\u001f\u007f<>"']/.test(trimmed) || !/^https?:\/\//i.test(trimmed)
        || !gedcomSafeHtmlLink(trimmed)) return null;
    try
    {
        const url = new URL(trimmed);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
        if (!url.hostname || !url.hostname.includes('.') || /^\.|\.$|\.\./.test(url.hostname)) return null;
        return { url: trimmed, title: url.hostname.replace(/^www\./i, '') || url.hostname };
    }
    catch { return null; }
}

// Compare the original evidence structure, independent of line numbers and
// CONT/CONC wrapping. Keeping even unsupported fields in the identity avoids
// collapsing two citations whose surviving readable text happens to agree.
function gedcomCitationIdentity(node)
{
    const parts = [node.value];
    const children = [];
    for (const child of node.children)
    {
        if (['CONT', 'CONC'].includes(child.tag))
            parts.push(child.tag === 'CONT' ? '\n' : '', child.value);
        else children.push(gedcomCitationIdentity(child));
    }
    return [node.tag, parts.join('').trim(), children];
}

// Exact normalized hierarchy and compatible coordinate evidence only. Do not
// merge by nearby coordinates, settlement name alone, or translated aliases.
// Retain every original spelling as an alias and the original fact text.
function gedcomFullPlaceKey(name)
{
    // Compare the whole authored hierarchy, not a locality-only query.
    // Preserve significant punctuation, type markers and component order.
    return String(name || '').normalize('NFC').toLowerCase().trim()
        .replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',')
        .replace(/(\p{L}{4,})\.$/u, '$1');
}
