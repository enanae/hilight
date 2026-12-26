/**
 * Word spans: every word of a section wrapped in a span that carries its
 * normalised form and its level. The stylesheet colours a span by its
 * data-level attribute alone.
 */
import { blockOf, BLOCKS, NOT_TEXT, textRuns, type TextRun } from '../text/blocks';
import { tokenizeBlock } from '../text/book-text';
import { wordKey } from '../text/tokenizer';
import type { Level, WordLevel } from '../types';

// Besides what is never text, words that are already wrapped are left alone.
const SKIPPED = `${NOT_TEXT}, .hl-word`;

/**
 * Wrap every word under root in <span class="hl-word" data-word="<key>" data-level="0|1|2">,
 * where the key is the word's dictionary form or normalised printed form
 * (see wordKey). Words are found per block of text. A word that the markup
 * cuts in pieces (a drop cap, a kanji compound with furigana) gets one span
 * per piece, all with the same data-word; the pieces after the first carry
 * data-cont. When the analyser gave a reading, a short definition or a form
 * to look the word up under, the first piece carries it in data-reading,
 * data-gloss or data-lookup, its class in the sentence in data-class (Token.wordClass), a verb or particle saved under the verb they make together (see
 * text/particle-verbs.ts) the two as printed in data-joined, and a compound's parts in data-parts, separated
 * by spaces. Every piece of a name (see Token.isName) carries data-name, every
 * piece of a grammar word (Token.isGrammar) data-grammar, every piece of a word put aside with Not for me
 * (Token.isSkipped) data-skip.
 */
export function highlightWords(root: ParentNode, language: string, levelOf: (word: string) => Level): void {
  for (const run of wordRuns(root)) markRun(run, language, levelOf);
}

/** The blocks of text under root whose words highlightWords wraps, in document order; each can be marked on its own (markRun). */
export function wordRuns(root: ParentNode): TextRun[] {
  return textRuns(root as Node, SKIPPED);
}

/** Wrap the words of one block of text (see highlightWords), telling onSpan of each span made. A run whose nodes left the tree is skipped. */
export function markRun(run: TextRun, language: string, levelOf: (word: string) => Level, onSpan?: (span: HTMLElement, word: string) => void): void {
  const doc = run.nodes[0]?.ownerDocument;
  if (!doc || !run.nodes[0]!.parentNode) return;
  // What each text node becomes: plain strings and word spans, in order.
  const pieces: (string | HTMLElement)[][] = run.nodes.map(() => []);
  // Read once: each read of a text node's data copies its whole text, which in a paragraph of 20,000 words made this
  // loop take seconds (edge-files:oneHugeParagraph).
  const lengths = run.nodes.map((node) => node.length);
  let position = 0;
  let n = 0;
  for (const token of tokenizeBlock(run.text, language)) {
    const word = token.isWord ? wordKey(token, language) : '';
    const end = position + token.text.length;
    let first = true;
    while (position < end) {
      while (n < run.nodes.length && run.offsets[n]! + lengths[n]! <= position) n++;
      const nodeStart = run.offsets[n];
      if (nodeStart === undefined) break;
      if (nodeStart > position) {
        // A space that stands for a <br> or a piece of code: it belongs to no node.
        position = Math.min(end, nodeStart);
        continue;
      }
      const sliceEnd = Math.min(end, nodeStart + lengths[n]!);
      const text = run.text.slice(position, sliceEnd);
      if (word) {
        const span = doc.createElement('span');
        span.className = 'hl-word';
        // Attributes rather than dataset: set on every word of a chapter, and dataset's names are converted at each use.
        span.setAttribute('data-word', word);
        span.setAttribute('data-level', String(levelOf(word)));
        if (token.isName) span.setAttribute('data-name', '');
        if (token.isGrammar) span.setAttribute('data-grammar', '');
        if (token.isSkipped) span.setAttribute('data-skip', '');
        if (!first) span.setAttribute('data-cont', '');
        else {
          if (token.reading) span.dataset.reading = token.reading;
          if (token.gloss) span.dataset.gloss = token.gloss;
          if (token.hanja) span.dataset.hanja = token.hanja;
          if (token.senses) span.dataset.senses = token.senses.join('\n');
          if (token.lookup) span.dataset.lookup = token.lookup;
          if (token.wordClass) span.dataset.class = token.wordClass;
          if (token.joined) span.dataset.joined = token.joined;
          if (token.parts && token.parts.length > 1) span.dataset.parts = token.parts.join(' ');
          if (token.endings) span.dataset.endings = token.endings.join(' ');
        }
        span.textContent = text;
        onSpan?.(span, word);
        pieces[n]!.push(span);
        first = false;
      } else {
        pieces[n]!.push(text);
      }
      position = sliceEnd;
    }
    position = end;
  }
  run.nodes.forEach((node, i) => {
    if (pieces[i]!.some((piece) => typeof piece !== 'string')) node.replaceWith(...pieces[i]!);
  });
}

/**
 * A block's text with its marking taken off, ready to be marked anew. `commit` puts it on the page, unless the new
 * marking is the one the page already has: then the page keeps its block, and `commit` gives, for each new word span,
 * the span on the page that stands for it.
 */
export interface FreshBlock {
  run: TextRun;
  commit: () => ReadonlyMap<Element, HTMLElement> | null;
}

/**
 * One block's run of text as it reads with its marking taken off (the elements matching `wrappers`: word spans,
 * drawn phrases), so that a section can be split into words again a block at a time, the screen first, instead of
 * all in one go (13 Dec 2026: splitting a long chapter again at once froze the page for over 2 s at a phone's speed).
 * The block's content is copied into another document, unwrapped and marked there, and put back in one change:
 * unwrapping thousands of spans on the page itself cost more than the marking. A block with other blocks inside is unwrapped in
 * place. Null when the run's text no longer stands in any element.
 */
export function freshBlock(run: TextRun, root: Node, wrappers: string): FreshBlock | null {
  const first = run.nodes.find((node) => node.parentElement);
  if (!first) return null;
  const block = blockOf(first.parentElement!, root);
  if (!block.querySelector(wrappers)) return { run, commit: () => null };
  if (holdsBlocks(block)) {
    const around = new Set<Element>();
    for (const node of run.nodes) {
      for (let element = node.parentElement; element && element !== block; element = element.parentElement) if (element.matches(wrappers)) around.add(element);
    }
    for (const element of around) element.replaceWith(...element.childNodes);
    for (const parent of new Set(run.nodes.map((node) => node.parentNode))) if (parent) mergeTextChildren(parent);
    const fresh = textRuns(block, SKIPPED).find((candidate) => candidate.text === run.text);
    return fresh ? { run: fresh, commit: () => null } : null;
  }
  // In a document of its own: each text node merged in the page's document costs the browser a pass over the page's
  // live ranges, which made merging the text nodes cost seconds at a phone's speed.
  const copy = scratchDocument().importNode(block, true);
  for (const element of copy.querySelectorAll(wrappers)) element.replaceWith(...element.childNodes);
  copy.normalize();
  const fresh = textRuns(copy, SKIPPED).find((candidate) => candidate.text === run.text);
  if (!fresh) return null;
  return {
    run: fresh,
    commit: () => {
      // Split the same way: the page keeps its block. Putting the same words back as new nodes made Safari lay the
      // line out anew, and words on it moved sideways by a pixel and back at each Next word (Ane, 14 Dec 2026).
      if (sameMarking(block, copy)) return pairedSpans(copy, block);
      block.replaceChildren(...[...copy.childNodes].map((node) => block.ownerDocument.adoptNode(node)));
      return null;
    },
  };
}

/** Whether other blocks stand inside this one: freshBlock then takes its marking off on the page itself. */
export const holdsBlocks = (block: Element): boolean => [...BLOCKS].some((name) => block.getElementsByTagName(name).length > 0);

/** Attributes that change while the page is read, not with the split: a drawn phrase's serial, and a word's state (pressed, open). */
const PASSING = new Set(['data-chunk', 'style']);

/**
 * Whether two blocks hold the same text marked the same way: the same nodes, texts and attributes, but for a word
 * span's classes (its state on the page: pressed, open, just marked) and the attributes in PASSING.
 */
export function sameMarking(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType === Node.TEXT_NODE) return (a as Text).data === (b as Text).data;
  if (a.nodeType === Node.ELEMENT_NODE && !sameElement(a as Element, b as Element)) return false;
  const left = a.childNodes;
  const right = b.childNodes;
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) if (!sameMarking(left[i]!, right[i]!)) return false;
  return true;
}

function sameElement(a: Element, b: Element): boolean {
  if (a.localName !== b.localName) return false;
  const word = a.classList.contains('hl-word');
  if (word !== b.classList.contains('hl-word')) return false;
  const kept = (element: Element) => [...element.attributes].filter((attribute) => !PASSING.has(attribute.name) && !(word && attribute.name === 'class'));
  const left = kept(a);
  if (left.length !== kept(b).length) return false;
  return left.every((attribute) => b.getAttribute(attribute.name) === attribute.value);
}

/** Each word span of a fresh copy with the span in the same place of the block on the page (sameMarking holds). */
function pairedSpans(copy: Element, block: Element): Map<Element, HTMLElement> {
  const onPage = block.querySelectorAll<HTMLElement>('.hl-word');
  const pairs = new Map<Element, HTMLElement>();
  copy.querySelectorAll('.hl-word').forEach((span, i) => pairs.set(span, onPage[i]!));
  return pairs;
}

let scratch: Document | null = null;
/** A document off the page, for work on copies of its blocks. */
function scratchDocument(): Document {
  scratch ??= document.implementation.createHTMLDocument('');
  return scratch;
}

/**
 * The runs of text under root that hold a word, its marked words' text included: what freshBlock takes, a block at a
 * time. Not the white space between two paragraphs: it belongs to the element that holds them all, so freshBlock went
 * through the whole chapter for each, and a long chapter split again took minutes at a phone's speed (23 Dec 2026).
 */
export function markedRuns(root: ParentNode): TextRun[] {
  return textRuns(root as Node, NOT_TEXT).filter((run) => /\p{L}/u.test(run.text));
}

/** Merge neighbouring text nodes among a node's own children (Node.normalize goes through the whole tree under it). */
function mergeTextChildren(parent: Node): void {
  let node = parent.firstChild;
  while (node) {
    const next = node.nextSibling;
    if (node instanceof Text && next instanceof Text) {
      node.appendData(next.data);
      next.remove();
      continue;
    }
    node = next;
  }
}

/** Undo highlightWords: unwrap the spans and merge the text nodes. */
export function unwrapWords(root: ParentNode): void {
  const parents = new Set<ParentNode>();
  for (const span of root.querySelectorAll<HTMLElement>('.hl-word')) {
    if (span.parentNode) parents.add(span.parentNode);
    span.replaceWith(...span.childNodes);
  }
  for (const parent of parents) (parent as Node).normalize();
}

/** Set data-level on the spans of the given words. */
export function paintLevels(root: ParentNode, entries: WordLevel[]): void {
  const levels = new Map(entries.map((entry) => [entry.word, entry.level]));
  for (const span of root.querySelectorAll<HTMLElement>('.hl-word')) {
    const level = levels.get(span.dataset.word ?? '');
    if (level !== undefined) span.dataset.level = String(level);
  }
}

/** Whether a word span is vocabulary: not a name or a grammar word, so it has a status, is counted, and the word-by-word mode stops at it. */
export function isVocabularySpan(span: HTMLElement): boolean {
  return span.dataset.name === undefined && span.dataset.grammar === undefined && span.dataset.skip === undefined;
}

/** The words under root, in document order: one span per word, the first piece of a word cut by markup. */
export function wordSpans(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('.hl-word:not([data-cont])')];
}
