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
 * A saved grammar pattern wears its mark on its own words only, so it is left
 * out only where all of those are taken (patternMarks).
 *
 * A saved expression met in another shape ("A saved expression met again in
 * another shape" in the plan):
 * - a variant the reader kept ("Same expression", variants.ts) is a chunk
 *   wherever its dictionary forms follow each other with only grammar words
 *   (grammar-words.ts) between them;
 * - a phrase with words set aside (aside.ts) is a chunk wherever its other
 *   words occur in order, with grammar words or, in a set-aside word's place,
 *   any one word between them;
 * - a partial match: a phrase's content words (not grammar words), all of
 *   them up to three and all but one from four (enoughOf), with its
 *   dictionary forms, in its order, with only grammar words
 *   between them (at most MAX_GAP in a row), is found (findMarks) but not
 *   drawn in the book, which has no room to ask whether it is the phrase
 *   (Ane, 10 Dec). None when every word matched is among the commonest
 *   words, nor for a pair the reader said is "Not the same". A chunk always
 *   wins over it.
 *
 * Neither runs across the end of a sentence, a dash that sets off speech, a
 * quote or a bracket (sentence-stops.ts): "irnos. Hay" is no phrase (Ane,
 * 12 Dec). A phrase saved with such a stop inside it ("Sr. Dursley") may.
 */
import type { SavedPhrase } from './db';
import { expressionOf } from './aside';
import { commonWords, grammarWords } from './grammar-words';
import { partsOf as joinedPartsOf } from '../text/joined-words';
import { holdsStop } from '../text/sentence-stops';
import { blockOf } from '../text/blocks';
import { scratchRange } from '../text/scratch-range';
import { everyPatternIn, formsForPatterns, isPatternWord, knownPatterns, patternWords, type GrammarPattern, type PatternWord } from './grammar-patterns';

/** The most grammar words in a row that may stand between two words of an expression. */
export const MAX_GAP = 3;

export interface PhrasePattern {
  /** The saved phrase's id. */
  id: string;
  /** Its words as saved, and their dictionary forms. */
  words: readonly string[];
  forms: readonly string[];
  level: number;
  /** Its place among the language's phrases, oldest first: the tie-breaker. */
  order: number;
  /**
   * Set for a pattern whose words may have grammar words between them (a
   * variant, a phrase with words set aside): before word k + 1, how many words
   * of any kind may stand in for set-aside words. Absent: the words are adjacent.
   */
  gaps?: readonly number[];
  /** Whether it was saved with a stop between its words ("Sr. Dursley"), so that it may be found across one. */
  crossesStops?: boolean;
}

/** A saved phrase's content words, for partial matches. */
export interface PartialSource {
  id: string;
  level: number;
  order: number;
  /** The dictionary forms of its content words, in order. */
  forms: readonly string[];
  /** Keys (dictionary forms joined by a space) the reader said are not the same expression. */
  declined: ReadonlySet<string>;
}

/** A language's saved phrases, ready to be looked for. */
export interface ChunkPatterns {
  /** Patterns by their first word's dictionary form, longest first. */
  byFirst: ReadonlyMap<string, readonly PhrasePattern[]>;
  /** The dictionary form of a word as the patterns were made with. */
  formOf(word: string): string;
  /** Every dictionary form a word may be read with for a grammar pattern: its key, and as printed (formsForPatterns). */
  formsForPatterns(word: string, printed: string): readonly string[];
  /** Every dictionary form a pattern holds, and every word a phrase was saved with. */
  forms: ReadonlySet<string>;
  words: ReadonlySet<string>;
  /** Whether a word (with its dictionary form) is a grammar word of the language. */
  isGrammar(word: string, form: string): boolean;
  /** Partial sources by each content word's dictionary form, with that word's place in the source. */
  partial: ReadonlyMap<string, readonly { source: PartialSource; at: number }[]>;
  /** Whether a dictionary form is among the commonest words. */
  isCommon(form: string): boolean;
  /** The words a printed word stands for: its two words when it is two joined ("del": de, el), else itself. */
  partsOf(word: string): readonly string[];
  /** The language's grammar patterns (grammar-patterns.ts) and those saved, by name; absent when none is saved. */
  grammar?: { patterns: readonly GrammarPattern[]; saved: ReadonlyMap<string, PhrasePattern> };
}

/** The key of a run of dictionary forms, as kept in a phrase's variants and declined pairs. */
export const formsKey = (forms: readonly string[]): string => forms.join(' ');

/**
 * A phrase's words read word by word, with the words joined into one ("del", "au", "im") read as their two words, so
 * that "por debajo del metro" holds "por debajo de". Its last word, when joined, counts only as its first word: the
 * article in it belongs to what follows the phrase ("por debajo del" saved is found in "por debajo de Londres").
 */
function readThroughJoined(
  words: readonly string[],
  forms: readonly string[],
  partsOf: (word: string) => readonly string[],
  gaps?: readonly number[],
): { words: string[]; forms: string[]; gaps?: number[] } {
  const out: { words: string[]; forms: string[]; gaps: number[] } = { words: [], forms: [], gaps: [] };
  words.forEach((word, i) => {
    const parts = partsOf(word);
    const taken = parts.length === 1 ? [] : i === words.length - 1 ? parts.slice(0, 1) : parts;
    if (taken.length === 0) {
      if (i > 0) out.gaps.push(gaps?.[i - 1] ?? 0);
      out.words.push(word);
      out.forms.push(forms[i]!);
      return;
    }
    taken.forEach((part, k) => {
      if (i > 0 || k > 0) out.gaps.push(k === 0 ? (gaps?.[i - 1] ?? 0) : 0);
      out.words.push(part);
      out.forms.push(part);
    });
  });
  return gaps ? out : { words: out.words, forms: out.forms };
}

/**
 * The patterns of a language's saved phrases; null when it has none. `candidates` gives every dictionary form a printed
 * word may have (forms.ts), which grammar patterns are read with.
 */
export function chunkPatterns(
  phrases: readonly SavedPhrase[],
  formOf: (word: string) => string,
  language = '',
  candidates: (printed: string) => readonly string[] = () => [],
): ChunkPatterns | null {
  if (phrases.length === 0) return null;
  const byFirst = new Map<string, PhrasePattern[]>();
  const forms = new Set<string>();
  const words = new Set<string>();
  const partial = new Map<string, { source: PartialSource; at: number }[]>();
  const grammar = grammarWords(language);
  const isGrammar = (word: string, form: string) => grammar(word, form);
  const partsOf = (word: string) => joinedPartsOf(word, language);
  const add = (pattern: PhrasePattern) => {
    pattern.forms.forEach((form) => forms.add(form));
    pattern.words.forEach((word) => words.add(word));
    const list = byFirst.get(pattern.forms[0]!);
    if (list) list.push(pattern);
    else byFirst.set(pattern.forms[0]!, [pattern]);
  };
  const oldestFirst = [...phrases].sort((a, b) => (a.saved < b.saved ? -1 : a.saved > b.saved ? 1 : 0));
  const grammarPatterns = oldestFirst.some(isSavedPattern) ? knownPatterns(language) : null;
  const savedPatterns = new Map<string, PhrasePattern>();
  oldestFirst.forEach((phrase, order) => {
    const base = { id: phrase.id, level: phrase.level, order, ...(holdsStop(phrase.text) && { crossesStops: true }) };
    // A grammar pattern is found by its own rules (chunkBlock), never by its saved words.
    if (isSavedPattern(phrase)) {
      const pattern = grammarPatterns?.find((p) => patternWords(p).join(' ') === phrase.id);
      if (!pattern) return;
      savedPatterns.set(pattern.shown, { ...base, words: phrase.words, forms: phrase.words });
      // A word that turns out to be a form of one of its words may make a new place of it (recognise.ts).
      for (const form of dictionaryFormsIn(pattern)) forms.add(form);
      return;
    }
    phrase.words.forEach((word) => words.add(word));
    // The expression: the words saved, or those not set aside.
    const saved = expressionOf(phrase);
    const expression = readThroughJoined(saved.words, saved.words.map(formOf), partsOf, saved.gaps);
    const expressionForms = expression.forms;
    if (expressionForms.length >= 2) add({ ...base, ...expression });
    for (const variant of phrase.variants ?? []) {
      if (variant.forms.length < 2) continue;
      const forms = readThroughJoined(variant.forms, variant.forms, partsOf).forms;
      if (forms.length >= 2) add({ ...base, words: variant.words, forms, gaps: forms.slice(1).map(() => 0) });
    }
    // Its content words, for partial matches.
    const content = expression.words.flatMap((word, i) => (isGrammar(word, expressionForms[i]!) ? [] : [expressionForms[i]!]));
    if (content.length < 2) return;
    const source: PartialSource = { id: base.id, level: base.level, order, forms: content, declined: new Set(phrase.notSame ?? []) };
    content.forEach((form, at) => {
      forms.add(form);
      const list = partial.get(form);
      if (list) list.push({ source, at });
      else partial.set(form, [{ source, at }]);
    });
  });
  for (const list of byFirst.values()) list.sort((a, b) => b.forms.length - a.forms.length || a.order - b.order);
  const drawnPatterns = grammarPatterns && savedPatterns.size > 0 ? { grammar: { patterns: grammarPatterns, saved: savedPatterns } } : {};
  const readForPatterns = (word: string, printed: string) => formsForPatterns(word, printed, language, formOf, candidates);
  return { byFirst, formOf, formsForPatterns: readForPatterns, forms, words, isGrammar, partial, isCommon: commonWords(language), partsOf, ...drawnPatterns };
}

/**
 * Whether a phrase of the patterns can start at this word (a book's key of it): a paragraph with no such word holds
 * none, and is passed over without looking for marks. A phrase may start in a joined word ("Al principio" is read
 * a + el + principio: it was counted 0 times, Ane, 12 Dec).
 */
export function mayStart(patterns: ChunkPatterns, word: string): boolean {
  return holdsForm(patterns.byFirst, patterns, word);
}

/** Whether a word is one of a phrase's content words, so that a partial match may hold it. */
export function mayBePartOf(patterns: ChunkPatterns, word: string): boolean {
  return holdsForm(patterns.partial, patterns, word);
}

function holdsForm(byForm: ReadonlyMap<string, unknown>, patterns: ChunkPatterns, word: string): boolean {
  return byForm.has(patterns.formOf(word)) || patterns.partsOf(word).some((part) => byForm.has(part));
}

/** The grammar patterns the reader saved, of a language's (chunkPatterns's grammar), worked out once a set of patterns. */
const savedPatternLists = new WeakMap<object, readonly GrammarPattern[]>();
export function savedOnly(grammar: { patterns: readonly GrammarPattern[]; saved: ReadonlyMap<string, unknown> }): readonly GrammarPattern[] {
  let list = savedPatternLists.get(grammar);
  if (!list) savedPatternLists.set(grammar, (list = grammar.patterns.filter((pattern) => grammar.saved.has(pattern.shown))));
  return list;
}

/** The dictionary forms a pattern's steps ask for ("=ir"). */
function dictionaryFormsIn(pattern: GrammarPattern): string[] {
  return pattern.steps.flatMap((step) => (step.kind === 'words' ? step.shapes.filter((shape) => shape.kind === 'form').map((shape) => shape.text) : []));
}

/** Whether a saved phrase is a grammar pattern (its words are a pattern's, grammar-patterns.ts patternWords). */
export function isSavedPattern(phrase: Pick<SavedPhrase, 'words'>): boolean {
  return phrase.words.some(isPatternWord);
}

export interface ChunkMatch {
  /** The first and last word of the occurrence, as indexes into the words given. */
  start: number;
  end: number;
  pattern: PhrasePattern;
}

export interface PartialMatch {
  /** The first and last word matched, as indexes into the words given. */
  start: number;
  end: number;
  /** The words matched (not the grammar words between them), as indexes. */
  matched: number[];
  source: PartialSource;
  /** Their dictionary forms, joined by a space. */
  key: string;
}

/** Whether a pattern occurs from `start`: the index of its last word, and whether the printed words are the saved ones; null when it does not. */
function matchFrom(pattern: PhrasePattern, start: number, read: ReadWords): { end: number; exact: boolean } | null {
  const found = wordsFrom(pattern, start, read);
  if (!found || pattern.crossesStops) return found;
  for (let i = start; i < found.end; i++) if (read.stops[i]) return null;
  return found;
}

/** Whether the pattern's words occur from `start`, whatever stands between them (matchFrom). */
function wordsFrom(pattern: PhrasePattern, start: number, { words, forms, grammar }: ReadWords): { end: number; exact: boolean } | null {
  const n = pattern.forms.length;
  const { gaps } = pattern;
  if (!gaps) {
    if (start + n > forms.length) return null;
    let exact = true;
    for (let k = 0; k < n; k++) {
      if (forms[start + k] !== pattern.forms[k]) return null;
      exact &&= words[start + k] === pattern.words[k];
    }
    return { end: start + n - 1, exact };
  }
  let at = start;
  let exact = words[start] === pattern.words[0];
  for (let k = 1; k < n; k++) {
    let others = gaps[k - 1] ?? 0;
    let between = 0;
    let j = at + 1;
    for (;;) {
      if (j >= forms.length) return null;
      if (forms[j] === pattern.forms[k]) break;
      if (grammar[j] && between < MAX_GAP) between++;
      else if (others > 0) others--;
      else return null;
      j++;
    }
    exact &&= words[j] === pattern.words[k];
    at = j;
  }
  return { end: at, exact };
}

/**
 * The occurrences to draw among the saved forms of one block's words, in
 * order: no two overlap (see the file's comment for which one wins).
 * `grammar`: which of the words are grammar words (none when absent).
 */
export function findChunks(words: readonly string[], patterns: ChunkPatterns, grammarGiven?: readonly boolean[], formsGiven?: readonly string[], stops: readonly boolean[] = []): ChunkMatch[] {
  return findMarks(words, patterns, grammarGiven, formsGiven, false, stops).chunks;
}

/**
 * A block's words read word by word (see readThroughJoined): for each, the printed word it is in, whether it begins
 * it, and whether a stop (sentence-stops.ts) follows it.
 */
interface ReadWords {
  words: readonly string[];
  forms: readonly string[];
  grammar: readonly boolean[];
  from: readonly number[];
  begins: readonly boolean[];
  stops: readonly boolean[];
}

function readBlock(words: readonly string[], forms: readonly string[], grammar: readonly boolean[], stops: readonly boolean[], patterns: ChunkPatterns): ReadWords {
  const out = { words: [] as string[], forms: [] as string[], grammar: [] as boolean[], from: [] as number[], begins: [] as boolean[], stops: [] as boolean[] };
  words.forEach((word, i) => {
    const parts = patterns.partsOf(word);
    if (parts.length === 1) {
      out.words.push(word);
      out.forms.push(forms[i]!);
      out.grammar.push(grammar[i]!);
      out.from.push(i);
      out.begins.push(true);
      out.stops.push(stops[i] === true);
      return;
    }
    parts.forEach((part, k) => {
      out.words.push(part);
      out.forms.push(part);
      out.grammar.push(patterns.isGrammar(part, part));
      out.from.push(i);
      out.begins.push(k === 0);
      out.stops.push(k === parts.length - 1 && stops[i] === true);
    });
  });
  return out;
}

/** The chunks and the partial matches of one block's words; a partial match never overlaps a chunk. */
export function findMarks(
  words: readonly string[],
  patterns: ChunkPatterns,
  grammarGiven?: readonly boolean[],
  formsGiven?: readonly string[],
  withPartials = true,
  /** For each word, whether a stop follows it (sentence-stops.ts); none when absent. */
  stops: readonly boolean[] = [],
): { chunks: ChunkMatch[]; partials: PartialMatch[] } {
  const printedForms = formsGiven ?? words.map((word) => patterns.formOf(word));
  const printedGrammar = grammarGiven ?? words.map((word, i) => patterns.isGrammar(word, printedForms[i]!));
  const read = readBlock(words, printedForms, printedGrammar, stops, patterns);
  const { chunks, taken } = chunksAmong(read, patterns);
  // A printed word taken in part (the "de" of "del") is taken whole.
  const takenWords = new Set(read.from.filter((_, i) => taken[i]));
  read.from.forEach((word, i) => {
    if (takenWords.has(word)) taken[i] = 1;
  });
  const toPrinted = (i: number) => read.from[i]!;
  const partials = withPartials && patterns.partial.size > 0 ? findPartials(read, taken, patterns) : [];
  return {
    chunks: chunks.map((chunk) => ({ ...chunk, start: toPrinted(chunk.start), end: toPrinted(chunk.end) })),
    partials: partials.map((partial) => ({
      ...partial,
      start: toPrinted(partial.start),
      end: toPrinted(partial.end),
      matched: [...new Set(partial.matched.map(toPrinted))],
    })),
  };
}

/** The chunks among a block's words (read word by word), and which of them they take. A chunk begins where a printed word does. */
function chunksAmong(read: ReadWords, patterns: ChunkPatterns): { chunks: ChunkMatch[]; taken: Uint8Array } {
  const { words, forms, begins } = read;
  const found: (ChunkMatch & { exact: boolean })[] = [];
  for (let start = 0; start < forms.length; start++) {
    if (!begins[start]) continue;
    const candidates = patterns.byFirst.get(forms[start]!);
    if (!candidates) continue;
    for (const pattern of candidates) {
      const match = matchFrom(pattern, start, read);
      if (match) found.push({ start, end: match.end, pattern, exact: match.exact });
    }
  }
  const taken = new Uint8Array(words.length);
  const chunks: ChunkMatch[] = [];
  if (found.length > 0) {
    found.sort(
      (a, b) =>
        b.end - b.start - (a.end - a.start) || a.start - b.start || Number(b.exact) - Number(a.exact) || a.pattern.order - b.pattern.order,
    );
    for (const match of found) {
      let free = true;
      for (let i = match.start; i <= match.end && free; i++) free = taken[i] === 0;
      if (!free) continue;
      for (let i = match.start; i <= match.end; i++) taken[i] = 1;
      chunks.push({ start: match.start, end: match.end, pattern: match.pattern });
    }
    chunks.sort((a, b) => a.start - b.start);
  }
  return { chunks, taken };
}

/** Partial matches among words not taken by a chunk (see the file's comment). */
/**
 * How many of a phrase's content words a partial match needs: all of them up to three, one fewer from four. Two words
 * of a longer phrase are another phrase, not another shape of it (first-page check, 8 Dec: 你在 offered for 你在做什麼,
 * longues barbes for de longues barbes blanches, был очень for Но было уже очень поздно).
 */
export function enoughOf(contentWords: number): number {
  return Math.max(2, contentWords <= 3 ? contentWords : contentWords - 1);
}

function findPartials({ forms, grammar, stops }: ReadWords, taken: Uint8Array, patterns: ChunkPatterns): PartialMatch[] {
  const found: PartialMatch[] = [];
  for (let i = 0; i < forms.length; i++) {
    if (taken[i] || grammar[i]) continue;
    const entries = patterns.partial.get(forms[i]!);
    if (!entries) continue;
    let best: PartialMatch | null = null;
    for (const { source, at } of entries) {
      const matched = [i];
      let last = at;
      let between = 0;
      for (let j = i + 1; j < forms.length && !taken[j] && !stops[j - 1]; j++) {
        if (grammar[j]) {
          if (++between > MAX_GAP) break;
          continue;
        }
        const next = source.forms.indexOf(forms[j]!, last + 1);
        if (next < 0) break;
        matched.push(j);
        last = next;
        between = 0;
      }
      if (matched.length < enoughOf(source.forms.length)) continue;
      const matchedForms = matched.map((m) => forms[m]!);
      if (matchedForms.every(patterns.isCommon)) continue;
      const key = formsKey(matchedForms);
      if (source.declined.has(key)) continue;
      if (!best || matched.length > best.matched.length || (matched.length === best.matched.length && source.order < best.source.order)) {
        best = { start: i, end: matched.at(-1)!, matched, source, key };
      }
    }
    if (best) {
      found.push(best);
      // The words after it are looked at from its end on: no two partial matches overlap.
      i = best.end;
    }
  }
  return found;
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
  const range = scratchRange(first.ownerDocument!);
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

/** Wrap the text from the start of `first` to the end of `last` (word pieces of one block) in elements of a class. */
function wrapRun(first: HTMLElement, last: HTMLElement, className: string, data: Record<string, string>): HTMLElement[] {
  const doc = first.ownerDocument;
  return siblingRuns(outerOf(first), outerOf(last)).map((run) => {
    const chunk = doc.createElement('span');
    chunk.className = className;
    Object.assign(chunk.dataset, data);
    run[0]!.parentNode!.insertBefore(chunk, run[0]!);
    chunk.append(...run);
    return chunk;
  });
}

/** Wrap the text from the start of `first` to the end of `last` (word pieces of one block) as one chunk. */
export function wrapChunk(first: HTMLElement, last: HTMLElement, pattern: PhrasePattern): HTMLElement[] {
  return asOneChunk(wrapRun(first, last, CHUNK_CLASS, { level: String(pattern.level), phrase: pattern.id }));
}

/**
 * Wrap a saved grammar pattern's own words, each run of them apart, as one chunk (pattern panel round, 17 Dec 2026):
 * 趁 and 的時候 of 趁河馬從水裡出來吃草的時候 wear the pattern's level, and the words it is built around keep their own
 * marks and open as themselves. Drawn from its first word to its last, the pattern hid every word in between, and
 * marking it felt like marking this one sentence (Ane). `runs` are the first and last pieces of each run of own words.
 */
export function wrapPatternChunk(runs: readonly (readonly [HTMLElement, HTMLElement])[], pattern: PhrasePattern): HTMLElement[] {
  return asOneChunk(runs.flatMap(([first, last]) => wrapRun(first, last, CHUNK_CLASS, { level: String(pattern.level), phrase: pattern.id })));
}

/** The elements drawn for one phrase, in order: a serial they share in data-chunk, and data-rest on all but the first. */
function asOneChunk(elements: HTMLElement[]): HTMLElement[] {
  const id = String(++serial);
  elements.forEach((element, at) => {
    element.dataset.chunk = id;
    if (at > 0) element.dataset.rest = '';
  });
  return elements;
}

/**
 * The place of a word span in a saved phrase drawn on the page: the phrase's level, and whether the word is the first
 * of the phrase's own words. Null for a word in no phrase. Read at every step of the word-by-word mode, so nothing
 * outside the phrase is looked at.
 */
export function placeInChunk(span: HTMLElement): { level: string | undefined; first: boolean } | null {
  const chunk = span.closest<HTMLElement>(`.${CHUNK_CLASS}`);
  if (!chunk) return null;
  return { level: chunk.dataset.level, first: chunk.dataset.rest === undefined && chunk.querySelector('.hl-word') === span };
}

/** Every element drawn for saved phrases. */
export const DRAWN_SELECTOR = `.${CHUNK_CLASS}`;

/** Remove every chunk under root, keeping what they held. */
export function unwrapChunks(root: ParentNode): void {
  const chunks = [...root.querySelectorAll<HTMLElement>(DRAWN_SELECTOR)];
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
 * document order (every piece, those that continue a word included). Partial
 * matches are not drawn: the page has no room to ask whether they are the
 * phrase, so that question belongs to the phrase's Vocabulary page (Ane, 10 Dec).
 * Returns the number drawn.
 */
export function chunkBlock(pieces: readonly HTMLElement[], patterns: ChunkPatterns): number {
  const firsts: number[] = [];
  pieces.forEach((piece, i) => {
    if (piece.dataset.cont === undefined) firsts.push(i);
  });
  if (firsts.length < 2) return 0;
  const words = firsts.map((i) => pieces[i]!.dataset.word ?? '');
  const forms = words.map((word) => patterns.formOf(word));
  const grammar = firsts.map((i, k) => pieces[i]!.dataset.grammar !== undefined || patterns.isGrammar(words[k]!, forms[k]!));
  const lastPieceOf = (end: number) => pieces[(firsts[end + 1] ?? pieces.length) - 1]!;
  const stops = firsts.map((_, k) => k < firsts.length - 1 && holdsStop(textBetween(lastPieceOf(k), pieces[firsts[k + 1]!]!)));
  const chunks = findChunks(words, patterns, grammar, forms, stops);
  // A saved grammar pattern is drawn as a phrase is, from its first word to its last, where no phrase is drawn.
  const read = (k: number): PatternWord => ({
    ...readPrinted(pieces.slice(firsts[k], firsts[k + 1] ?? pieces.length), words[k]!, patterns),
    before: k === 0 ? '' : textBetween(lastPieceOf(k - 1), pieces[firsts[k]!]!),
  });
  const saved = patterns.grammar;
  const found = saved ? patternMarks(firsts.map((_, k) => read(k)), saved, chunks) : [];
  for (const { start, end, pattern } of chunks) wrapChunk(pieces[firsts[start]!]!, lastPieceOf(end), pattern);
  for (const { own, pattern } of found) {
    wrapPatternChunk(ownRuns(own).map(([start, end]) => [pieces[firsts[start]!]!, lastPieceOf(end)] as const), pattern);
  }
  return chunks.length + found.length;
}

/** A word's text from all its pieces, and the forms patterns read it with. */
function readPrinted(pieces: readonly HTMLElement[], word: string, patterns: ChunkPatterns): Pick<PatternWord, 'printed' | 'forms'> {
  const printed = pieces.map((piece) => piece.textContent ?? '').join('');
  return { printed, forms: patterns.formsForPatterns(word, printed) };
}

/**
 * The words each saved grammar pattern marks among a block's words: its own words that no phrase and no pattern before
 * it has marked. Only a word can be taken, not the stretch from a pattern's first word to its last: a phrase saved in
 * the gap, or another pattern that shares a word or lies across it, left a pattern the reader had just given a level
 * without any highlight (給……聽 beside a saved ……給, 25 Dec 2026). Only the saved patterns are looked for: one the
 * reader has not saved never hides a saved one.
 */
function patternMarks(read: readonly PatternWord[], grammar: NonNullable<ChunkPatterns['grammar']>, chunks: readonly ChunkMatch[]): { own: number[]; pattern: PhrasePattern }[] {
  const taken = new Set<number>();
  for (const { start, end } of chunks) for (let k = start; k <= end; k++) taken.add(k);
  return everyPatternIn(read, savedOnly(grammar)).flatMap((at) => {
    const pattern = grammar.saved.get(at.pattern.shown);
    const own = at.own.filter((k) => !taken.has(k));
    if (!pattern || own.length === 0) return [];
    own.forEach((k) => taken.add(k));
    return [{ own, pattern }];
  });
}

/** Runs of neighbouring word indices, as [first, last] pairs, in order. */
function ownRuns(own: readonly number[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const k of [...own].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last[1] === k - 1) last[1] = k;
    else runs.push([k, k]);
  }
  return runs;
}

/** The text from the end of one word piece to the start of a later one. */
function textBetween(before: Node, after: Node): string {
  const range = scratchRange(before.ownerDocument!);
  range.setStartAfter(outerOf(before as Element));
  range.setEndBefore(outerOf(after as Element));
  return range.toString();
}

/** The first pieces of the words of the drawn element (all its pieces) a span is in, in order. */
function drawnWords(span: HTMLElement, className: string): { element: HTMLElement; words: HTMLElement[] } | null {
  const element = span.closest<HTMLElement>(`.${className}`);
  const serialOf = element?.dataset.chunk;
  if (!element || !serialOf) return null;
  // A phrase stays inside its block: the rest of the chapter, which can be a whole novel, is not searched.
  const words = [...blockOf(element).querySelectorAll<HTMLElement>(`.${className}[data-chunk="${serialOf}"] .hl-word:not([data-cont])`)];
  return words.length > 0 ? { element, words } : null;
}

/** The words of the chunk a word span is in (first pieces, in order), or null when it is in none. */
export function chunkWordsAround(span: HTMLElement): { words: HTMLElement[]; id: string } | null {
  const drawn = drawnWords(span, CHUNK_CLASS);
  return drawn ? { words: drawn.words, id: drawn.element.dataset.phrase ?? '' } : null;
}

/** A partial match on the page: the saved phrase it is like, its words, those matched, and their dictionary forms' key. */
export interface PartialOnPage {
  id: string;
  words: HTMLElement[];
  matched: HTMLElement[];
  key: string;
}

