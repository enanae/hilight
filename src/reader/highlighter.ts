/**
 * Word spans: every word of a section wrapped in a span that carries its
 * normalised form and its level. The stylesheet colours a span by its
 * data-level attribute alone.
 */
import { normalizeWord, tokenize } from '../text/tokenizer';
import type { Level, WordLevel } from '../types';

const SKIPPED = 'script, style, .hl-word';

/** Wrap every word under root in <span class="hl-word" data-word="<normalised>" data-level="0|1|2">. Text inside script/style and inside existing .hl-word spans is skipped. */
export function highlightWords(root: ParentNode, language: string, levelOf: (word: string) => Level): void {
  const node = root as Node;
  const doc = node.ownerDocument ?? (node as Document);
  const walker = doc.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
    acceptNode: (text) =>
      text.parentElement?.closest(SKIPPED) || !text.textContent?.trim()
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);

  for (const text of texts) {
    const fragment = doc.createDocumentFragment();
    for (const token of tokenize(text.data, language)) {
      const word = token.isWord ? normalizeWord(token.text, language) : '';
      if (!word) {
        fragment.append(token.text);
        continue;
      }
      const span = doc.createElement('span');
      span.className = 'hl-word';
      span.dataset.word = word;
      span.dataset.level = String(levelOf(word));
      span.textContent = token.text;
      fragment.append(span);
    }
    text.replaceWith(fragment);
  }
}

/** Undo highlightWords: unwrap the spans and merge the text nodes. */
export function unwrapWords(root: ParentNode): void {
  const parents = new Set<ParentNode>();
  for (const span of wordSpans(root)) {
    if (span.parentNode) parents.add(span.parentNode);
    span.replaceWith(...span.childNodes);
  }
  for (const parent of parents) (parent as Node).normalize();
}

/** Set data-level on the spans of the given words. */
export function paintLevels(root: ParentNode, entries: WordLevel[]): void {
  const levels = new Map(entries.map((entry) => [entry.word, entry.level]));
  for (const span of wordSpans(root)) {
    const level = levels.get(span.dataset.word ?? '');
    if (level !== undefined) span.dataset.level = String(level);
  }
}

/** All word spans under root, in document order. */
export function wordSpans(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('.hl-word')];
}
