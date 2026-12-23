/**
 * A printed word that is two dictionary words (Swedish "kon": the noun "cone", and a form of "ko", "cow"; Danish "var":
 * "cover", and a form of "være", "be"): which family the Family tab grows from. The candidates are the word itself and
 * each dictionary word the language's table of forms says it is a form of, where the family file has a family for it.
 * The likely one is read off what the reader picked in the word's meanings, else off its sentence's translation.
 */
import { fittingSense, type SentenceTranslations } from '../dictionary/sense-fit';
import { familyOf, type FamilyData } from './families';

/** One word the printed word may be, with the family file's short gloss for it. */
export interface WordChoice {
  word: string;
  gloss: string;
}

/**
 * The words the printed word may be: itself first, then the dictionary words it is a form of. Fewer than two when there
 * is nothing to choose (the word is one dictionary word, or only one of them has a family).
 */
export function wordChoices(data: FamilyData, word: string, lemmas: readonly string[]): WordChoice[] {
  if (data.kind !== 'roots') return [];
  const keys = new Set<string>();
  const choices: WordChoice[] = [];
  for (const w of [word, ...lemmas]) {
    const key = familyOf(data, w)?.key;
    // Two words of one family grow the same tree: nothing to choose between them.
    if (!key || keys.has(key)) continue;
    keys.add(key);
    choices.push({ word: w, gloss: data.words[w]?.g ?? '' });
  }
  return choices;
}

/** A picked meaning that says whose form the word is: "definite singular of ko". */
const FORM_OF = /\bof\s+(\S+?)[.,;:)]*$/u;

/**
 * The index of the likely word: the one the reader's picked meaning names ("… of ko") or fits; else the one the
 * sentence's translation fits; else the word itself (0). Translations are English-glossed families' only judge, so a
 * gloss that the translation does not share leaves the word as it is.
 */
export function likelyChoice(choices: readonly WordChoice[], picked: string | null, translations: SentenceTranslations | null): number {
  if (choices.length < 2) return 0;
  if (picked) {
    const named = picked.trim().match(FORM_OF)?.[1];
    const at = named ? choices.findIndex((choice) => choice.word === named) : -1;
    if (at >= 0) return at;
    const fits = fitting(choices, { whole: picked, own: picked.split(/\s+/), to: 'en' });
    if (fits >= 0) return fits;
  }
  const fits = translations ? fitting(choices, translations) : -1;
  return fits >= 0 ? fits : 0;
}

function fitting(choices: readonly WordChoice[], translations: SentenceTranslations): number {
  return fittingSense(
    choices.map((choice) => ({ text: choice.gloss, partOfSpeech: '' })),
    translations,
  );
}
