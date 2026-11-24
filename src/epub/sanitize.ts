import DOMPurify from 'dompurify';

const PURIFY_CONFIG = {
  USE_PROFILES: { html: true, svg: true },
  FORBID_TAGS: ['style', 'link', 'iframe', 'object', 'embed', 'form'],
  FORBID_ATTR: ['style'],
  // DOMPurify's default list plus blob:, so rewritten image sources survive.
  ALLOWED_URI_REGEXP:
    /^(?:(?:(?:f|ht)tps?|mailto|tel|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
};

/** The children of `body` (from an XHTML or HTML document) as sanitised HTML. */
export function sanitizeBody(body: Element): string {
  const html = document.implementation.createHTMLDocument('');
  for (const node of Array.from(body.childNodes)) html.body.append(html.importNode(node, true));
  return DOMPurify.sanitize(html.body.innerHTML, PURIFY_CONFIG);
}

/** Remove comments, @import rules, @font-face blocks and every declaration that contains url(). */
export function cleanCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/[^;{}]*url\([^)]*\)[^;{}]*;?/gi, '');
}
