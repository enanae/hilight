/**
 * Very long sections and paragraphs, cut into pieces a phone can show.
 *
 * Many epubs keep a whole book in one file, and a .txt copied from the web can hold a whole novel in one paragraph.
 * The reader puts a section's every word on the page at once, so a section of a million characters made 590,000
 * page elements: ten seconds frozen while it opened and over a gigabyte of memory in Chrome, past the point where an
 * iPhone closes the page. The same text in one paragraph never showed at all (crash red team, 21 Dec 2026).
 *
 * A paragraph longer than LONGEST_PARAGRAPH_CHARS is cut into paragraphs at sentence ends, and a section longer than
 * PART_CHARS into parts, each shown as a section of its own, cut where a paragraph starts.
 */

/** A section with more text than this is shown in parts: about 35,000 words of Spanish, a few hours of reading. */
export const PART_CHARS = 200_000;
/** A paragraph with more text than this is cut into several: real paragraphs, even Proust's, stay below it. */
export const LONGEST_PARAGRAPH_CHARS = 10_000;
/** About how long each paragraph cut from a longer one is. */
const PARAGRAPH_PIECE_CHARS = 4_000;

/** Elements that hold text as blocks: a cut between two parts goes before one of them. */
const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'dd', 'div', 'dl', 'dt', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul',
]);

const isBlock = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE && BLOCKS.has((node as Element).localName.toLowerCase());

/** A place in a text node: a cut goes there. */
interface Cut {
  node: Text;
  offset: number;
}

/** A sentence's end: its stop, any closing quotes or brackets, then the space after it (none after CJK stops). */
const SENTENCE_END = /[.!?…]["'”’»)\]]*\s+|[。！？][」』”’）】]*/gu;

/**
 * Where to cut `text` near `wanted`: after the first sentence end from there on, within `reach`; else after the last
 * space before it; else at `wanted` itself, never between the two halves of a character outside the BMP.
 */
export function cutOffset(text: string, wanted: number, reach: number): number {
  SENTENCE_END.lastIndex = wanted;
  const end = SENTENCE_END.exec(text);
  if (end && end.index < wanted + reach) return end.index + end[0].length;
  const space = text.lastIndexOf(' ', wanted);
  if (space > 0 && space > wanted - reach) return space + 1;
  const low = text.charCodeAt(wanted);
  return low >= 0xdc00 && low <= 0xdfff ? wanted + 1 : wanted;
}

/**
 * What `range` holds, inside `root`, as a fragment that keeps every element around it up to `root`: a cut inside an
 * <em>, or a part inside a <div> wrapping the whole book, keeps that element (a copy of it, without its children).
 */
function contentsWithin(range: Range, root: Node): DocumentFragment {
  const doc = root.ownerDocument!;
  let held: Node = range.cloneContents();
  for (let around: Node | null = range.commonAncestorContainer; around && around !== root; around = around.parentNode) {
    if (around.nodeType !== Node.ELEMENT_NODE) continue;
    const copy = around.cloneNode(false);
    copy.appendChild(held);
    held = copy;
  }
  const fragment = doc.createDocumentFragment();
  fragment.appendChild(held);
  return fragment;
}

/** The text nodes under `root`, in document order. */
function textNodes(root: Node): Text[] {
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) found.push(node as Text);
  return found;
}

/** Places to cut the text under `root` into pieces of about `every` characters, at sentence ends where there are any. */
function cutsEvery(root: Node, every: number): Cut[] {
  const cuts: Cut[] = [];
  const total = root.textContent?.length ?? 0;
  let seen = 0;
  let next = every;
  for (const node of textNodes(root)) {
    // Read once: each read of a text node's data is a new copy of it, and a book on one line is one node of millions of
    // characters (a one-line .txt froze a 4x slowed phone for 3 s, 21 Dec 2026).
    const data = node.data;
    const length = data.length;
    while (next < seen + length && total - next > every / 4) {
      const offset = cutOffset(data, next - seen, every / 2);
      if (offset <= 0 || offset >= length) break;
      cuts.push({ node, offset });
      next = seen + offset + every;
    }
    seen += length;
  }
  return cuts;
}

/** The blocks under `root` (and `root` itself) that hold no other block: paragraphs, headings, list items. */
function innermostBlocks(root: Element): Element[] {
  const holdsNoBlock = (element: Element) => !Array.from(element.getElementsByTagName('*')).some(isBlock);
  if (holdsNoBlock(root)) return [root];
  return Array.from(root.getElementsByTagName('*')).filter((element) => isBlock(element) && holdsNoBlock(element));
}

/**
 * Cut every paragraph under `body` longer than LONGEST_PARAGRAPH_CHARS into paragraphs of about PARAGRAPH_PIECE_CHARS,
 * at sentence ends. Each piece is a copy of the paragraph (its class, its language) holding its share of the text; only
 * the first keeps the paragraph's id. Text straight in `body`, in no block, is cut into <div>s.
 */
export function cutLongParagraphs(body: Element): void {
  for (const block of innermostBlocks(body)) {
    if ((block.textContent?.length ?? 0) <= LONGEST_PARAGRAPH_CHARS) continue;
    const cuts = cutsEvery(block, PARAGRAPH_PIECE_CHARS);
    if (cuts.length === 0) continue;
    const doc = block.ownerDocument;
    const only = block.childNodes.length === 1 ? block.firstChild : null;
    if (only?.nodeType === Node.TEXT_NODE && block !== body) {
      // A paragraph of plain text (a .txt on one line) is sliced once, not copied through a range for every piece.
      const data = (only as Text).data;
      const ends = [...cuts.map((cut) => cut.offset), data.length];
      block.replaceWith(
        ...ends.map((end, i) => {
          const piece = block.cloneNode(false) as Element;
          if (i > 0) piece.removeAttribute('id');
          piece.append(doc.createTextNode(data.slice(i === 0 ? 0 : ends[i - 1], end)));
          return piece;
        }),
      );
      continue;
    }
    const pieces: Element[] = [];
    const range = doc.createRange();
    for (let i = 0; i <= cuts.length; i++) {
      const from = cuts[i - 1];
      const to = cuts[i];
      if (from) range.setStart(from.node, from.offset);
      else range.setStart(block, 0);
      if (to) range.setEnd(to.node, to.offset);
      else range.setEnd(block, block.childNodes.length);
      const piece = block === body ? doc.createElementNS(body.namespaceURI, 'div') : (block.cloneNode(false) as Element);
      if (i > 0) piece.removeAttribute('id');
      piece.append(contentsWithin(range, block));
      pieces.push(piece);
    }
    if (block === body) body.replaceChildren(...pieces);
    else block.replaceWith(...pieces);
  }
}

/** A section's text in parts: each part's body, and the part each id of the section is in. */
export interface Parts {
  bodies: Element[];
  partById: Map<string, number>;
}

/**
 * `body` in parts of at most about PART_CHARS characters of text each, cut before a block (a paragraph, a heading)
 * once a part holds its share of the text; `body` alone when its text is short enough. Each part is a copy of `body`
 * holding its share; an element that runs across a cut (a <div> around the whole book) is copied into each part it
 * runs into. Long paragraphs should be cut first (cutLongParagraphs), so that a block start comes soon after each share.
 */
export function cutIntoParts(body: Element): Parts {
  const total = body.textContent?.length ?? 0;
  const partById = new Map<string, number>();
  if (total <= PART_CHARS) return { bodies: [body], partById };
  const share = total / Math.ceil(total / PART_CHARS);
  const doc = body.ownerDocument;
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const starts: Element[] = [];
  let seen = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      seen += (node as Text).data.length;
      continue;
    }
    const element = node as Element;
    // Cut before a block once this part holds its share, unless only a little text is left for the last part.
    if (isBlock(element) && seen >= share * (starts.length + 1) && total - seen > share / 4) starts.push(element);
    const id = element.getAttribute('id');
    if (id && !partById.has(id)) partById.set(id, starts.length);
  }
  const bodies: Element[] = [];
  const range = doc.createRange();
  for (let i = 0; i <= starts.length; i++) {
    const from = starts[i - 1];
    const to = starts[i];
    if (from) range.setStartBefore(from);
    else range.setStart(body, 0);
    if (to) range.setEndBefore(to);
    else range.setEnd(body, body.childNodes.length);
    const part = body.cloneNode(false) as Element;
    part.append(contentsWithin(range, body));
    bodies.push(part);
  }
  return { bodies, partById };
}
