import sanitizeHtml from 'sanitize-html';

/**
 * Cleans news HTML from the editor before it is stored: only the formatting the editor offers survives
 * (paragraphs, headings, bold/italic/underline, lists, quotes, links). Scripts, styles, event handlers,
 * images and javascript: links are removed. The public page prints the stored HTML as is.
 */
export function sanitizeNewsHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'h2', 'h3', 'strong', 'em', 'u', 's', 'ol', 'ul', 'li', 'blockquote', 'a'],
    allowedAttributes: { a: ['href', 'rel'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }),
      b: 'strong',
      i: 'em',
    },
    // Quill writes an empty paragraph as <p><br></p>; keep line breaks but drop empty tags.
    exclusiveFilter: (frame) => frame.tag !== 'br' && frame.tag !== 'p' && !frame.text.trim() && !frame.mediaChildren.length,
  });
}

