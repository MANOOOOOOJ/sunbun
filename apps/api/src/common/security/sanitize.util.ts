import DOMPurify from 'isomorphic-dompurify';

const SAFE_BLOG_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'b',
  'i',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'blockquote',
  'a',
];

const SAFE_BLOG_ATTRS = ['href', 'target', 'rel'];

/**
 * Strips all HTML tags and unsafe payloads for plain-text fields (reviews, contact messages).
 */
export function sanitizePlainText(dirty: string): string {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  }).trim();
}

/**
 * Sanitizes rich HTML content (blog posts) via DOMPurify with a strict tag & attribute allowlist.
 */
export function sanitizeRichHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: SAFE_BLOG_TAGS,
    ALLOWED_ATTR: SAFE_BLOG_ATTRS,
    ALLOW_DATA_ATTR: false,
  }).trim();
}
