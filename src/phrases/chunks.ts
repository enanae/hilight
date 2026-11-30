/**
 * Saved phrases recognised in the text and drawn as chunks (sprint C.1 of
 * docs/phrase-selection-plan.md). A phrase occurs where its words' dictionary
 * forms (forms.ts) follow each other in the same order, with nothing but
 * spaces and punctuation between them, inside one block of text. Where it
 * occurs, its words are wrapped in an element, <span class="hl-chunk">, that
 * carries the phrase's level (data-level) and draws one mark over the words
 * and the spaces between them; the words' own marks are not drawn inside it
 * (book-words.css). The words keep their spans and levels.
 *
 * Where two occurrences overlap, the one with more words is drawn, then the
 * one that starts earlier; of two saved phrases that match the same words,
 * the one whose saved words are the printed ones, then the one saved first.
 */
import type { SavedPhrase } from './db';

export interface PhrasePattern {
  /** The saved phrase's id. */
  id: string;
  /** Its words as saved, and their dictionary forms. */
  words: readonly string[];
  forms: readonly string[];
  level: number;
  /** Its place among the language's phrases, oldest first: the tie-breaker. */
  order: number;
}

/** A language's saved phrases, ready to be looked for. */
export interface ChunkPatterns {
  /** Patterns by their first word's dictionary form, longest first. */
  byFirst: ReadonlyMap<string, readonly PhrasePattern[]>;
  /** The dictionary form of a word as the patterns were made with. */
  formOf(word: string): string;
  /** Every dictionary form a pattern holds, and every word a phrase was saved with. */
  forms: ReadonlySet<string>;
  words: ReadonlySet<string>;
}

/** The patterns of a language's saved phrases; null when it has none. */
export function chunkPatterns(phrases: readonly SavedPhrase[], formOf: (word: string) => string): ChunkPatterns | null {
  if (phrases.length === 0) return null;
  const byFirst = new Map<string, PhrasePattern[]>();
  const forms = new Set<string>();
  const words = new Set<string>();
  const oldestFirst = [...phrases].sort((a, b) => (a.saved < b.saved ? -1 : a.saved > b.saved ? 1 : 0));
  oldestFirst.forEach((phrase, order) => {
    const pattern: PhrasePattern = { id: phrase.id, words: phrase.words, forms: phrase.words.map(formOf), level: phrase.level, order };
    pattern.forms.forEach((form) => forms.add(form));
    phrase.words.forEach((word) => words.add(word));
    const list = byFirst.get(pattern.forms[0]!);
    if (list) list.push(pattern);
    else byFirst.set(pattern.forms[0]!, [pattern]);
  });
  for (const list of byFirst.values()) list.sort((a, b) => b.forms.length - a.forms.length || a.order - b.order);
  return { byFirst, formOf, forms, words };
}

export interface ChunkMatch {
  /** The first and last word of the occurrence, as indexes into the words given. */
  start: number;
  end: number;
  pattern: PhrasePattern;
}

/**
 * The occurrences to draw among the saved forms of one block's words, in
 * order: no two overlap (see the file's comment for which one wins).
 */
export function findChunks(words: readonly string[], patterns: ChunkPatterns): ChunkMatch[] {
  const found: (ChunkMatch & { exact: boolean })[] = [];
  const forms = words.map((word) => patterns.formOf(word));
  for (let start = 0; start < forms.length; start++) {
    const candidates = patterns.byFirst.get(forms[start]!);
    if (!candidates) continue;
    for (const pattern of candidates) {
      const n = pattern.forms.length;
      if (start + n > forms.length) continue;
      let ok = true;
      let exact = true;
      for (let k = 0; k < n && ok; k++) {
        ok = forms[start + k] === pattern.forms[k];
        exact &&= words[start + k] === pattern.words[k];
      }
      if (ok) found.push({ start, end: start + n - 1, pattern, exact });
    }
  }
  if (found.length === 0) return [];
  found.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) || a.start - b.start || Number(b.exact) - Number(a.exact) || a.pattern.order - b.pattern.order,
  );
  const taken = new Uint8Array(words.length);
  const chosen: ChunkMatch[] = [];
  for (const match of found) {
    let free = true;
    for (let i = match.start; i <= match.end && free; i++) free = taken[i] === 0;
    if (!free) continue;
    for (let i = match.start; i <= match.end; i++) taken[i] = 1;
    chosen.push({ start: match.start, end: match.end, pattern: match.pattern });
  }
  return chosen.sort((a, b) => a.start - b.start);
}

// ─── On the page ─────────────────────────────────────────────────────

export const CHUNK_CLASS = 'hl-chunk';

/** Numbers the chunks drawn, so that the pieces of one chunk (cut by markup) are found together. */
let serial = 0;

/** The node to wrap for a word piece: the piece, or the ruby around it, so that ruby text stays its ruby's child. */
function outerOf(piece: Element): Node {
  const ruby = piece.parentElement?.closest('ruby');
  return ruby && ruby.contains(piece) ? ruby : piece;
}

function siblings(from: Node | null, to: Node | null): Node[] {
  const out: Node[] = [];
  for (let n = from; n; n = n.nextSibling) {
    out.push(n);
    if (n === to) break;
  }
  return out;
}

/**
 * The nodes from `first` to `last` (inclusive) as runs of siblings that hold
 * them all and nothing else: one run when the two have the same parent,
 * more when markup begins or ends between them.
 */
function siblingRuns(first: Node, last: Node): Node[][] {
  const range = first.ownerDocument!.createRange();
  range.setStartBefore(first);
  range.setEndAfter(last);
  const common = range.commonAncestorContainer;
  const left: Node[][] = [];
  let a = first;
  let fromSelf = true;
  while (a.parentNode !== common) {
    const run = siblings(fromSelf ? a : a.nextSibling, null);
    if (run.length > 0) left.push(run);
    a = a.parentNode!;
    fromSelf = false;
  }
  const right: Node[][] = [];
  let b = last;
  let toSelf = true;
  while (b.parentNode !== common) {
    const end = toSelf ? b : b.previousSibling;
    if (end) right.push(siblings(b.parentNode!.firstChild, end));
    b = b.parentNode!;
    toSelf = false;
  }
  const start = fromSelf ? a : a.nextSibling;
  const end = toSelf ? b : b.previousSibling;
  const middle = start && end && (start === end || start.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING) ? [siblings(start, end)] : [];
  return [...left, ...middle, ...right.reverse()];
}

/** Wrap the text from the start of `first` to the end of `last` (word pieces of one block) as one chunk. */
export function wrapChunk(first: HTMLElement, last: HTMLElement, pattern: PhrasePattern): HTMLElement[] {
  const doc = first.ownerDocument;
  const id = String(++serial);
  return siblingRuns(outerOf(first), outerOf(last)).map((run) => {
    const chunk = doc.createElement('span');
    chunk.className = CHUNK_CLASS;
    chunk.dataset.level = String(pattern.level);
    chunk.dataset.phrase = pattern.id;
    chunk.dataset.chunk = id;
    run[0]!.parentNode!.insertBefore(chunk, run[0]!);
    chunk.append(...run);
    return chunk;
  });
}

/** Remove every chunk under root, keeping what it held. */
export function unwrapChunks(root: ParentNode): void {
  const chunks = [...root.querySelectorAll<HTMLElement>(`.${CHUNK_CLASS}`)];
  const parents = new Set<Node>();
  // Innermost first is not needed: chunks never nest.
  for (const chunk of chunks) {
    if (chunk.parentNode) parents.add(chunk.parentNode);
    chunk.replaceWith(...chunk.childNodes);
  }
  for (const parent of parents) parent.normalize();
}

/**
 * Find and draw the saved phrases among the word pieces of one block, in
 * document order (every piece, those that continue a word included).
 * Returns the number of chunks drawn.
 */
export function chunkBlock(pieces: readonly HTMLElement[], patterns: ChunkPatterns): number {
  const firsts: number[] = [];
  pieces.forEach((piece, i) => {
    if (piece.dataset.cont === undefined) firsts.push(i);
  });
  if (firsts.length < 2) return 0;
  const words = firsts.map((i) => pieces[i]!.dataset.word ?? '');
  const matches = findChunks(words, patterns);
  for (const { start, end, pattern } of matches) {
    const lastPiece = (firsts[end + 1] ?? pieces.length) - 1;
    wrapChunk(pieces[firsts[start]!]!, pieces[lastPiece]!, pattern);
  }
  return matches.length;
}

/** The words of the chunk a word span is in (first pieces, in order), or null when it is in none. */
export function chunkWordsAround(span: HTMLElement): { words: HTMLElement[]; id: string } | null {
  const chunk = span.closest<HTMLElement>(`.${CHUNK_CLASS}`);
  const serialOf = chunk?.dataset.chunk;
  if (!chunk || !serialOf) return null;
  const root = chunk.getRootNode() as ParentNode;
  const words = [...root.querySelectorAll<HTMLElement>(`.${CHUNK_CLASS}[data-chunk="${serialOf}"] .hl-word:not([data-cont])`)];
  return words.length > 0 ? { words, id: chunk.dataset.phrase ?? '' } : null;
}
