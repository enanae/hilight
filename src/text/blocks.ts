/**
 * Text as a reader sees it: grouped into blocks (paragraph, heading, list
 * item ...), so that a word is found whole even when the markup changes in
 * the middle of it, as in <b>W</b>ord or a kanji compound with furigana.
 */

export const BLOCKS: ReadonlySet<string> = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'dd', 'details', 'div',
  'dl', 'dt', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'hgroup', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody',
  'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);

// Code listings, inline code and formulas: not vocabulary, and a word boundary where they sit in a sentence.
const CODE = new Set(['pre', 'code', 'kbd', 'samp', 'tt', 'math']);

// Publishers that lay listings out in tables or divs mark the lines with a class.
const CODE_CLASSES = '.codeline, .programlisting, .sourceCode';

/** The notice and licence Project Gutenberg puts before and after a book's own text, in English. */
export const GUTENBERG_NOTICE = '#pg-header, #pg-footer, .pg-boilerplate';

/**
 * Not part of the running text: scripts and styles, code and formulas, the
 * reading aids above ruby text (furigana), and Project Gutenberg's notice.
 */
export const NOT_TEXT = `script, style, rt, rp, ${[...CODE].join(', ')}, ${CODE_CLASSES}, ${GUTENBERG_NOTICE}`;

/** A run of text nodes that share their nearest block-level ancestor. */
export interface TextRun {
  nodes: Text[];
  /**
   * The nodes' text joined. A <br>, a piece of code or a formula, or the edge
   * of a superscript or subscript (a footnote mark), adds a space.
   */
  text: string;
  /** Where each node's text starts in `text`. */
  offsets: number[];
}

/**
 * The block an element's text belongs to: its nearest block-level ancestor
 * (itself included), stopping at root or at the top element. textRuns(block)
 * gives the same run for a text node there as textRuns of the whole tree.
 */
export function blockOf(element: Element, root: Node | null = null): Element {
  let block = element;
  while (block !== root && !BLOCKS.has(block.localName) && block.parentElement) block = block.parentElement;
  return block;
}

/**
 * The text under root as runs, in document order. Text inside elements matching `skip` is left out. With `part`, only
 * from a node on, and no further than about so many characters: a long chapter is not read for a few lines.
 */
export function textRuns(root: Node, skip = NOT_TEXT, part?: { from: Node; enough: number }): TextRun[] {
  const doc = root.ownerDocument ?? (root as Document);
  const runs: TextRun[] = [];
  let run: TextRun | null = null;
  let runBlock: Element | null = null;
  let raised: Element | null = null;

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  if (part) walker.currentNode = part.from;
  let left = part?.enough ?? Infinity;
  for (let node = walker.nextNode(); node && left > 0; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const name = (node as Element).localName;
      if (run && (name === 'br' || CODE.has(name))) run.text += ' ';
      continue;
    }
    const parent = node.parentElement;
    if (!parent || parent.closest(skip)) continue;
    const block = blockOf(parent, root);
    if (!run || block !== runBlock) {
      run = { nodes: [], text: '', offsets: [] };
      runBlock = block;
      runs.push(run);
    }
    // "word<sup>21</sup>" is a word and a footnote mark, not the word "word21".
    const nowRaised = parent.closest('sup, sub');
    if (nowRaised !== raised && run.nodes.length > 0) run.text += ' ';
    raised = nowRaised;
    run.nodes.push(node as Text);
    run.offsets.push(run.text.length);
    run.text += (node as Text).data;
    left -= (node as Text).data.trim().length;
  }
  return runs;
}

/** The text of each block under root, whitespace collapsed, empty blocks dropped. */
export function blockTexts(root: Node): string[] {
  return textRuns(root)
    .map((run) => run.text.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}
