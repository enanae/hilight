/**
 * The dictionary forms the app knows for a word (stories FX4 and FX5): those its dictionary entry gives ("fue": ser,
 * ir) and those the table of forms gives ("dragen": drage, dra). The word may be looked up as any of them; the one in
 * use is the word's dictionary form now.
 */
import { entryForms, forms } from '../../../phrases/forms';
import { normalizeWord } from '../../../text/tokenizer';
import { spellingKeyOf } from '../../../text/word-key';
import type { DictionaryEntry } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';

export interface FormChoices {
  /** The forms offered, in the dictionary's order. */
  offered: string[];
  /** The one in use now. */
  current: string;
}

/**
 * The choices met this session, by language and printed word: once a word is looked up as another of its forms, the
 * entry shown is that form's, which no longer names the printed word's other forms; the choice stays offered.
 */
const met = new Map<string, string[]>();

/** The choices for a word saved under `word` and printed as `printed`; fewer than two forms offer no choice. */
export function formChoices(language: string, word: string, printed: string, entry: DictionaryEntry | null): FormChoices | null {
  const plain = normalizeWord(printed, language);
  const key = `${language}\n${plain}`;
  const fromEntry = entry ? entryForms(language, word, entry).map((form) => spellingKeyOf(form, language)) : [];
  let offered = onePerWord(language, [...fromEntry, ...forms.candidates(language, plain)].filter(Boolean));
  const before = met.get(key);
  if (offered.length > 1 && hasWord(language, offered, plain)) met.set(key, offered);
  else if (before && hasWord(language, before, word)) offered = before;
  if (offered.length <= 1) return null;
  const owner = vocabulary.levelWord(language, word);
  const current = spellingFor(language, offered, word) ?? spellingFor(language, offered, owner) ?? offered[0]!;
  return { offered, current };
}

/**
 * The forms with each word once: "schwester" (the printed word's key) and "Schwester" (its dictionary form) are one
 * word written two ways, and the one with the dictionary's capital is kept. A choice between them is no choice.
 */
function onePerWord(language: string, forms: string[]): string[] {
  const byWord = new Map<string, string>();
  for (const form of forms) {
    const word = normalizeWord(form, language);
    const kept = byWord.get(word);
    if (kept === undefined || (kept === word && form !== word)) byWord.set(word, form);
  }
  return [...byWord.values()];
}

/** The way `offered` writes `word`, whatever its case; undefined when it is not offered. */
function spellingFor(language: string, offered: string[], word: string): string | undefined {
  const wanted = normalizeWord(word, language);
  return offered.find((form) => normalizeWord(form, language) === wanted);
}

function hasWord(language: string, offered: string[], word: string): boolean {
  return spellingFor(language, offered, word) !== undefined;
}
