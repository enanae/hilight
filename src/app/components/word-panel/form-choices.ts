/**
 * The dictionary forms the app knows for a word (stories FX4 and FX5): those its dictionary entry gives ("fue": ser,
 * ir) and those the table of forms gives ("dragen": drage, dra). The word may be looked up as any of them; the one in
 * use is the word's dictionary form now.
 */
import { entryForms, forms } from '../../../phrases/forms';
import { normalizeWord } from '../../../text/tokenizer';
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
  const fromEntry = entry ? entryForms(word, entry).map((form) => normalizeWord(form, language)) : [];
  let offered = [...new Set([...fromEntry, ...forms.candidates(language, plain)])].filter(Boolean);
  const before = met.get(key);
  if (offered.length > 1 && offered.includes(plain)) met.set(key, offered);
  else if (before?.includes(word)) offered = before;
  if (offered.length <= 1) return null;
  const owner = vocabulary.levelWord(language, word);
  const current = offered.includes(word) ? word : offered.includes(owner) ? owner : offered[0]!;
  return { offered, current };
}
