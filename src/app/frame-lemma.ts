/**
 * Which of a spelling's dictionary words it is, read from what follows it, where the sentence's translation does not
 * say. Norwegian "la" is the verb la (let) or the past of legge (laid, made): "la meg gå" is let, "de la en plan" is
 * legge (Ane, 11 Dec: the panel said "to let"). Counted in real text, la has an infinitive after it, with no "å",
 * in 84% of its uses and legge in 1% (build-grammar-words, list 'bare-infinitive'). So where a spelling is a form of
 * one such verb and of another verb, an infinitive in the next words (before a comma, a conjunction or "å") makes it
 * the first, and none the other.
 */
import { forms } from '../phrases/forms';
import { loadedParadigms } from '../forms/paradigms';
import { grammarLists } from '../text/grammar-lists';

/** How many words after the spelling are looked at for the infinitive. */
const LOOK_AHEAD = 3;

/** The dictionary word the spelling is here, by what follows it (`after`, the sentence's text after it), or null. */
export function lemmaByFrame(language: string, word: string, after: string): string | null {
  const lists = grammarLists(language);
  const tables = loadedParadigms(language);
  if (!tables || !lists.any('bare-infinitive')) return null;
  const verbs = forms.candidates(language, word.toLocaleLowerCase()).filter((lemma) => isVerb(lemma));
  const taking = verbs.filter((lemma) => lists.has('bare-infinitive', lemma));
  const other = verbs.filter((lemma) => !lists.has('bare-infinitive', lemma));
  if (taking.length !== 1 || other.length === 0) return null;
  return infinitiveFollows(after) ? taking[0]! : other[0]!;

  function isVerb(lemma: string): boolean {
    return tables!.of(lemma).some((table) => table.kind === 'verb');
  }

  /** Whether one of the next words is an infinitive, before the clause or the bare infinitive's place ends. */
  function infinitiveFollows(text: string): boolean {
    const clause = text.split(/[^\p{L}\p{M}'’\s-]/u)[0] ?? '';
    for (const next of clause.trim().split(/\s+/u).filter(Boolean).slice(0, LOOK_AHEAD)) {
      const lower = next.toLocaleLowerCase();
      if (lists.has('infinitive-before', lower) && !isVerb(lower)) return false;
      if (tables!.of(lower).some((table) => table.kind === 'verb' && table.word.toLocaleLowerCase() === lower)) return true;
    }
    return false;
  }
}
