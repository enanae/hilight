/**
 * Word spans: every word of a section wrapped in a span that carries its
 * normalised form and its level. The stylesheet colours a span by its
 * data-level attribute alone.
 */
import { NOT_TEXT, textRuns, type TextRun } from '../text/blocks';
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
          if (token.senses) span.dataset.senses = token.senses.join('\n');
          if (token.lookup) span.dataset.lookup = token.lookup;
          if (token.wordClass) span.dataset.class = token.wordClass;
          if (token.joined) span.dataset.joined = token.joined;
          if (token.parts && token.parts.length > 1) span.dataset.parts = token.parts.join(' ');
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
