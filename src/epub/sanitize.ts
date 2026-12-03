import DOMPurify from 'dompurify';

const PURIFY_CONFIG = {
  USE_PROFILES: { html: true, svg: true },
  // Sound and video are left out too: their sources are not rewritten to the book's own files, so they could only play from the web.
  FORBID_TAGS: ['style', 'link', 'iframe', 'object', 'embed', 'form', 'audio', 'video', 'source', 'track'],
  FORBID_ATTR: ['style'],
  // DOMPurify's default list plus blob:, so rewritten image sources survive.
  ALLOWED_URI_REGEXP:
    /^(?:(?:(?:f|ht)tps?|mailto|tel|blob):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
};

/** Attributes (by local name, so xlink:href too) whose address the browser fetches when the element is shown. */
const FETCHED = new Set(['src', 'href', 'srcset', 'poster', 'background', 'data', 'action', 'formaction', 'ping']);

/** An address that stays on the device: a picture of the book (blob:), data written into the page, or a place in it. */
const LOCAL = /^\s*(?:blob:|data:|#)/i;

/**
 * Whether the attribute makes the browser load something from outside the
 * book. A link's own address is kept: nothing is fetched until the reader
 * follows it, and the reader opens a web address in a new tab.
 */
function fetchesFromOutside(element: Element, attribute: Attr): boolean {
  if (!FETCHED.has(attribute.localName.toLowerCase())) return false;
  if (element.localName === 'a' && attribute.localName === 'href') return false;
  return !LOCAL.test(attribute.value);
}

const purifier = DOMPurify(window);
// A book must not tell anyone on the web that, when or where it is being read.
purifier.addHook('afterSanitizeAttributes', (element) => {
  for (const attribute of Array.from(element.attributes ?? [])) {
    if (fetchesFromOutside(element, attribute)) element.removeAttributeNode(attribute);
  }
});

/** The children of `body` (from an XHTML or HTML document) as sanitised HTML, which loads nothing from outside the book. */
export function sanitizeBody(body: Element): string {
  const html = document.implementation.createHTMLDocument('');
  for (const node of Array.from(body.childNodes)) html.body.append(html.importNode(node, true));
  return purifier.sanitize(html.body.innerHTML, PURIFY_CONFIG);
}

/** A rule that styles the element holding the book (:host, :host-context); that element is the app's. */
const HOST_RULE = /[^{}]*:host[^{}]*\{[^{}]*\}/gi;

/**
 * Remove comments, @import rules, @font-face blocks, every declaration that
 * names an address (url() or image-set()) and every rule for the book's host.
 */
export function cleanCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/[^;{}]*(?:url|image-set)\([^)]*\)[^;{}]*;?/gi, '')
    .replace(HOST_RULE, '');
}
