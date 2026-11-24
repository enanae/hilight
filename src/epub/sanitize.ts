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

const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'dd', 'details', 'div',
  'dl', 'dt', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'hgroup', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody',
  'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);

/**
 * The text under `root`, one string per run of text nodes that share their
 * nearest block-level ancestor, whitespace collapsed, empty runs dropped.
 * A <br> counts as a space.
 */
export function blockTexts(root: Element): string[] {
  const blocks: string[] = [];
  let current: Element | null = null;
  let text = '';
  const flush = () => {
    const collapsed = text.replace(/\s+/g, ' ').trim();
    if (collapsed) blocks.push(collapsed);
    text = '';
  };
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element) {
      if (node.localName === 'br') text += ' ';
      continue;
    }
    const parent = node.parentElement;
    if (!parent || parent.closest('script, style')) continue;
    let block = parent;
    while (block !== root && !BLOCKS.has(block.localName) && block.parentElement) {
      block = block.parentElement;
    }
    if (block !== current) {
      flush();
      current = block;
    }
    text += node.nodeValue ?? '';
  }
  flush();
  return blocks;
}
