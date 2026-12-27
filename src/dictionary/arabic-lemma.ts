/**
 * The dictionary form of an Arabic word printed with its vowels, read off the language's tables of forms. Asked for by
 * lookup.ts when no line of the word's page has the printed vowels.
 */
import { printOfForm, vowelsAgree } from './arabic-vowels';
import { loadedParadigms, loadParadigms, type Paradigm } from '../forms/paradigms';
import { tableForm } from '../forms/registry';
import { ARABIC_MARKS } from '../text/arabic-marks';
import { primaryLanguage } from '../text/word-key';

/** An Arabic letter with a vowel mark (fatha to sukun) on it. */
const MARKED_LETTER = /[\u0621-\u064A]\u0651?[\u064B-\u0652]/gu;

/** The word's own vowelled headword, which tells apart verbs spelled alike (مَكُنَ, مَكَّنَ). */
const headwordOf = (paradigm: Paradigm): string | null => paradigm.cells.get(paradigm.kind === 'verb' ? 'past.3ms' : paradigm.kind === 'adj' ? 'sg.m' : 'sg.indef') ?? null;

/** A dictionary word, and its vowelled headword where the table of forms has one. */
export interface PrintedLemma {
  lemma: string;
  headword: string | null;
  /** Whether the form is a verb's. */
  verb: boolean;
}

/**
 * The dictionary word of an Arabic vowelled print by its tables of forms, which keep the vowels: the first word with a
 * form whose letters are one of `forms` (the word, then its shorter forms) and whose vowels agree with the print's,
 * the last vowel too, and no past when `present`, with the vowelled headword of its table. Null when the tables are
 * not to be had or have no such form.
 */
export async function arabicLemmaByVowels(language: string, forms: readonly string[], vowelled: string, present: boolean): Promise<PrintedLemma | null> {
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
        // A word spelled like another's has its line under its vowelled headword (مَكَّنَ): pages are asked by letters.
        return { lemma: lemma.replace(ARABIC_MARKS, ''), headword: headwordOf(paradigm), verb: paradigm.kind === 'verb' };
      }
    }
  }
  return null;
}

/** The first letter of a verb in the present with a u on it, after "and" and the future's س: يُظهر, وتُظهر, سيُظهر. */
const PRESENT_WITH_U = /^[وف]?[\u064E]?س?[\u064E]?[أنيت]\u064F/u;

/**
 * Verbs that the u on the first letter tells from the commoner verb of the same letters: يُظهر is "it shows", of أظهر, and
 * يَظهر "it appears", of ظهر. Only where the commoner verb is not said in the passive, which is printed with the same u
 * (يُعرف "is known" stays with عرف).
 */
const VERB_WITH_U: ReadonlyMap<string, string> = new Map([
  ['ظهر', 'أظهر'], ['عاد', 'أعاد'], ['شرف', 'أشرف'], ['حق', 'حقق'], ['لقي', 'ألقى'],
  ['جرى', 'أجرى'], ['ثنى', 'أثنى'], ['أصم', 'صمم'], ['سهم', 'أسهم'],
]);

const SHADDA_INSIDE = /\u0651(?=.*[\u0621-\u064A])/u;
/** The letters before each doubled letter of a word. */
const doubledAfter = (word: string): string[] => word.split('\u0651').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('').replace(ARABIC_MARKS, ''));
const doublesTheSame = (print: string, cell: string): boolean => doubledAfter(print).every((start) => doubledAfter(cell).includes(start));

/**
 * The dictionary word of a print whose one or two marks say that it is another word than its bare letters usually are:
 * نعلّم "we teach" is علّم, not علم "to know". Null when the marks do not tell, and the bare letters are to be read.
 */
export async function arabicLemmaByOneMark(language: string, forms: readonly string[], vowelled: string): Promise<PrintedLemma | null> {
  if (primaryLanguage(language) !== 'ar') return null;
  const usual = forms.map((form) => tableForm(language, form)).find((lemma) => lemma !== null);
  const withU = usual && PRESENT_WITH_U.test(vowelled) ? VERB_WITH_U.get(usual) : undefined;
  if (withU) return { lemma: withU, headword: null, verb: true };
  if (!SHADDA_INSIDE.test(vowelled)) return null;
  const table = loadedParadigms(language) ?? (await loadParadigms(language));
  if (!table) return null;
  for (const form of forms) {
    const print = printOfForm(vowelled, form);
    if (print === null || !SHADDA_INSIDE.test(print)) continue;
    // The usual word first, so that the marks only choose another where they do not fit it.
    const lemmas = [...table.lemmasOf(form)].sort((a, b) => Number(b.replace(ARABIC_MARKS, '') === usual) - Number(a.replace(ARABIC_MARKS, '') === usual));
    for (const lemma of lemmas) {
      const paradigm = table.of(lemma).find(({ cells }) => [...cells.values()].some((cell) => cell.replace(ARABIC_MARKS, '') === form && vowelsAgree(print, cell) && doublesTheSame(print, cell)));
      if (paradigm) return { lemma: lemma.replace(ARABIC_MARKS, ''), headword: headwordOf(paradigm), verb: paradigm.kind === 'verb' };
    }
  }
  return null;
}
