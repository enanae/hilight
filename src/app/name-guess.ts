/**
 * Whether the open word looks like a name, and how much of the text is the name (stories NM2 and NM3): read off the
 * page around the word's span (see text/name-guess.ts for the rules).
 */
import type { LookupResult } from '../types';
import { peekDefinition } from '../dictionary/definition-memory';
import { tableForm } from '../forms/registry';
import { commonWords } from '../phrases/grammar-words';
import { nameRun, runText, suggestedRun, type TextWord } from '../text/name-guess';
import { normalizeWord } from '../text/tokenizer';
import { blockWordsAt, reader } from './actions';
import { nameSearchOf } from './name-search';
import { suggestsNames } from './names';

/**
 * What the word's line offers: Name for the word itself, or the whole name of several words around it (the first and
 * last word's spans, for the outline, and its printed text). Null when the word does not look like a name.
 */
export type NameGuess = { kind: 'word' } | { kind: 'run'; text: string; first: HTMLElement; last: HTMLElement } | null;

/**
 * The guess for the word whose span is `span`: by the name finder's suggestions (Chinese), by capital letters, else
 * Name for a word with no definition. `hasDefinition` is what the word's own lookup found (null while it runs).
 */
export function guessName(span: HTMLElement | null, language: string, hasDefinition: boolean | null): NameGuess {
  const block = span ? blockWordsAt(span.firstChild) : null;
  const index = block?.words.findIndex((word) => word.spans.includes(span!)) ?? -1;
  const noDefinition: NameGuess = hasDefinition === false ? { kind: 'word' } : null;
  if (!block || index < 0) return noDefinition;
  const words: TextWord[] = block.words.map((word, i) => ({ printed: word.printed, after: block.text.slice(word.end, block.words[i + 1]?.start ?? word.end) }));
  const run = suggestedRun(words, index, suggestedNames(language)) ?? nameRun(words, index, language, (i) => (i === index ? hasDefinition !== false : ordinaryWord(language, words[i]!.printed)));
  if (!run) return noDefinition;
  if (run.start === run.end) return { kind: 'word' };
  return { kind: 'run', text: runText(words, run.start, run.end), first: block.words[run.start]!.spans[0]!, last: block.words[run.end]!.spans.at(-1)! };
}

/** What a word's lookup says about its definition: found, not found, or not known yet (still looking, or offline). */
export function definitionFound(result: LookupResult | null): boolean | null {
  if (!result) return null;
  if (result.ok) return true;
  return result.reason === 'not-found' ? false : null;
}

/** The names the name finder suggested in the open book and the reader did not turn down; none outside Chinese. */
function suggestedNames(language: string): string[] {
  const book = reader.book.value;
  if (!book || !suggestsNames(language)) return [];
  const search = nameSearchOf(book, language);
  return search.kind === 'done' ? search.names.map((name) => name.text).filter((text) => !search.rejected.has(text)) : [];
}

/** Whether a word is an ordinary word of the language, as far as is known without waiting: common, in the form table, or looked up already. */
function ordinaryWord(language: string, printed: string): boolean {
  const key = normalizeWord(printed, language);
  return commonWords(language)(key) || tableForm(language, printed) !== null || peekDefinition(language, key) !== null;
}
