/**
 * The dictionary form of an Arabic word printed with its vowels, read off the language's tables of forms. Asked for by
 * lookup.ts when no line of the word's page has the printed vowels.
 */
import { printOfForm, vowelsAgree } from './arabic-vowels';
import { loadedParadigms, loadParadigms } from '../forms/paradigms';
import { ARABIC_MARKS } from '../text/arabic-marks';
import { primaryLanguage } from '../text/word-key';

/** An Arabic letter with a vowel mark (fatha to sukun) on it. */
const MARKED_LETTER = /[\u0621-\u064A]\u0651?[\u064B-\u0652]/gu;

/**
 * The dictionary word of an Arabic vowelled print by its tables of forms, which keep the vowels: the first word with a
 * form whose letters are one of `forms` (the word, then its shorter forms) and whose vowels agree with the print's,
 * the last vowel too, and no past when `present`, with the vowelled headword of its table. Null when the tables are
 * not to be had or have no such form.
 */
export async function arabicLemmaByVowels(language: string, forms: readonly string[], vowelled: string, present: boolean): Promise<{ lemma: string; headword: string | null } | null> {
  if (primaryLanguage(language) !== 'ar') return null;
  const table = loadedParadigms(language) ?? (await loadParadigms(language));
  if (!table) return null;
  for (const form of forms) {
    const print = printOfForm(vowelled, form);
    // A print with a vowel on one letter only (a name such as بِن) says too little to choose a word by.
    if (print === null || (print.match(MARKED_LETTER) ?? []).length < 2) continue;
    for (const lemma of table.lemmasOf(form)) {
      for (const paradigm of table.of(lemma)) {
        // After أَنْ, لَمْ or the future's سَ the print is no past (presentAfter, arabicAfterFuture).
        const cells = [...paradigm.cells].filter(([name]) => !(present && paradigm.kind === 'verb' && name.startsWith('past.'))).map(([, cell]) => cell);
        if (!cells.some((cell) => cell.replace(ARABIC_MARKS, '') === form && vowelsAgree(print, cell, { strictEnd: true }))) continue;
        // The word's own vowelled headword, which tells apart verbs spelled alike (مَكُنَ, مَكَّنَ).
        const head = paradigm.cells.get(paradigm.kind === 'verb' ? 'past.3ms' : paradigm.kind === 'adj' ? 'sg.m' : 'sg.indef');
        // A word spelled like another's has its line under its vowelled headword (مَكَّنَ): pages are asked by letters.
        return { lemma: lemma.replace(ARABIC_MARKS, ''), headword: head ?? null };
      }
    }
  }
  return null;
}
