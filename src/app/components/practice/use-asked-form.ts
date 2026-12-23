/**
 * The form a Produce card's gap asks for (Ane, 10 Dec: "tengo" also fit "No ___ nada que hacer aquí", which asked for
 * "tenemos"): the word as printed in the sentence, the tense or grid of its table that holds it, and the hint the gap
 * shows ("nosotros · present"). Found in the language's form tables, as the word panel's Forms tab finds it.
 */
import { useMemo } from 'preact/hooks';
import { normalizeWord, tokenize, wordKey } from '../../../text/tokenizer';
import type { DictionaryEntry } from '../../../types';
import { standsFor } from '../../../vocab/stands-for';
import { useParadigms } from '../vocab/use-paradigms';
import { cardHolding, formHintParts, tablesFor, type FormHintParts } from '../word-panel/FormCard';
import type { FoundCard } from '../../../forms/paradigm-layout';

export interface AskedForm {
  /** The word as printed in the sentence: the answer. */
  printed: string;
  /** The tense or grid that holds it, shown with the answer. */
  found: FoundCard;
  /** What the gap shows: the persons as chips and the tense ("nosotros", "present"); null when the sentence has the
   * dictionary form, which needs no hint. */
  hint: FormHintParts | null;
}

/**
 * The asked-for form of `word` in `sentence`; null where the language has no tables, the table names no place for
 * it, or the tables are still being fetched (Practice fetches them as it opens, so that a card seldom waits).
 */
export function useAskedForm(lang: string, word: string, sentence: string | null, entry: DictionaryEntry | null): AskedForm | null {
  const paradigms = useParadigms(lang);
  return useMemo(() => {
    if (!paradigms || paradigms === 'loading' || !sentence) return null;
    const token = tokenize(sentence, lang).find((t) => t.isWord && standsFor(wordKey(t, lang), word, lang));
    if (!token) return null;
    const tables = tablesFor(paradigms, entry?.lemma ?? word, token.text, lang);
    const described = entry?.definitions.map((definition) => definition.text).join('; ') ?? '';
    const found = tables && cardHolding(tables.tables, token.text, lang, described);
    if (!tables || !found) return null;
    // The dictionary form asks for nothing a reader must work out (Ane, 10 Dec: "singular" in the gap for rumor).
    const plain = normalizeWord(token.text, lang) === normalizeWord(tables.word, lang);
    const hint = plain ? null : formHintParts(found, token.text, lang);
    return plain || hint ? { printed: token.text, found, hint } : null;
  }, [paradigms, sentence, lang, word, entry]);
}
