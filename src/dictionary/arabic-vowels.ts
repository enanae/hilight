/**
 * Reading an Arabic word by the vowels it is printed with (first-page check, 8 Dec 2026). Wiktionary names its pages
 * without vowel marks, so one page holds every word written with the same letters: أنك holds أَنِكْ and أُنَكْ, forms
 * of a vulgar verb, and a children's book's أَنَّكِ "that you" (أَنَّ with ـكِ) landed on them. Learners' books print
 * the vowels, and the lines of a form's page name the vowelled form they are about, so a line whose forms all
 * disagree with the print is about another word and is left out. When no line is left, the page has no entry for the
 * word and the lookup goes on to its other forms (أن, with the joined pronoun taken off). When none of those has an
 * entry either, the whole page is shown: Wiktionary may just not list the printed form (أُحِبُّ on أحب).
 *
 * The saved word keeps no vowel marks (word-key.ts); only the choice of entry goes by them, and the answers are
 * cached apart for each printed form (see vowelSource), so that a lookup without the print still sees the whole page.
 */
import type { Section } from './wiktionary';
import { OWN_FORM_LINKS } from './wiktionary-page';

/** Short vowels, tanween, shadda and sukun (U+064B to U+0652) and the superscript alef (U+0670). */
const VOWEL_MARK = /[ً-ْٰ]/u;
const SHADDA = 'ّ';
const FATHA = '\u064E';
const SUPERSCRIPT_ALEF = '\u0670';
const TATWEEL = 'ـ';

/** The printed form when it is an Arabic word printed with vowel marks: the lookup then goes by them. Null otherwise. */
export function vowelledPrint(language: string, printed: string | undefined): string | null {
  return language === 'ar' && printed !== undefined && VOWEL_MARK.test(printed) ? printed.normalize('NFC') : null;
}

/** The cache source of the answers for one vowelled print: apart from the plain source, which keeps the whole page. */
export function vowelSource(source: string, vowelled: string | null): string {
  return vowelled === null ? source : `${source}#${vowelled}`;
}

/** A word as its letters, each with the vowel marks written on it. */
function lettersWithMarks(word: string): { letter: string; marks: string }[] {
  const letters: { letter: string; marks: string }[] = [];
  for (const char of word.normalize('NFC')) {
    if (char === TATWEEL) continue;
    const last = letters[letters.length - 1];
    if (VOWEL_MARK.test(char)) {
      // The superscript alef is a long a written over the letter (لٰكِنَّ), which a print writes with a fatha (لَكِنَّ).
      const mark = char === SUPERSCRIPT_ALEF ? FATHA : char;
      if (last && !last.marks.includes(mark)) last.marks = [...last.marks, mark].sort().join('');
    } else {
      // A final ى and ي are told apart by page names, not always by prints (مَنَى, مِنِّي): compared as one letter.
      letters.push({ letter: char === 'ى' ? 'ي' : char, marks: '' });
    }
  }
  return letters;
}

/**
 * Whether a vowelled form may be the printed word: the same letters, and the same marks on every letter that both
 * mark, but the last, whose case ending changes with the sentence (شَعْرِ, شَعْرُ). A letter one of them leaves
 * unmarked agrees with anything (a print often leaves out the sukun); a form with other letters is not judged and agrees.
 */
export function vowelsAgree(printed: string, form: string, { strictEnd = false } = {}): boolean {
  const a = lettersWithMarks(printed);
  const b = lettersWithMarks(form);
  if (a.length !== b.length || a.some((x, i) => x.letter !== b[i]!.letter)) return true;
  if (!endAgrees(a[a.length - 1], b[b.length - 1], strictEnd)) return false;
  return a.slice(0, -1).every((x, i) => {
    const y = b[i]!;
    if (x.marks === '' || y.marks === '') return true;
    if (x.marks === y.marks) return true;
    // A shadda printed without its vowel, or the other way round, still says which letter is doubled.
    return x.marks.replace(SHADDA, '') === '' || y.marks.replace(SHADDA, '') === '' ? x.marks.includes(SHADDA) === y.marks.includes(SHADDA) : false;
  });
}

/**
 * Whether the last letters may be the same word's. Their vowels are the case or mood ending and agree whatever they
 * are, but a doubled last letter is part of the word, which a print shows with a shadda: أُمِّي "my mother" is not
 * أُمِّيّ "maternal". With `strictEnd` the vowel must agree too, where it can only be one: after the future's سَ the
 * verb ends in -u, so سَأَقْرَأُ is أَقْرَأُ "I read", not أَقْرَأَ "he made someone read".
 */
function endAgrees(printed: { marks: string } | undefined, form: { marks: string } | undefined, strictEnd: boolean): boolean {
  if (!printed || !form) return true;
  if (form.marks.includes(SHADDA) && !printed.marks.includes(SHADDA)) return false;
  if (!strictEnd || printed.marks === '' || form.marks === '') return true;
  return printed.marks.replace(SHADDA, '') === form.marks.replace(SHADDA, '');
}

/**
 * The print of a shorter form of the printed word (see fallback-forms.ts): the letters the two share in a row, with
 * the marks the print gives them, and the form's other letters (a ة the stem ends in) unmarked. وَجَدَّتِي looked up
 * as جدة is printed جَدَّة, so the page's جِدَّة "newness" is left out and جَدَّة "grandmother" kept. Null when the
 * form shares fewer than two letters in a row with the print.
 */
export function printOfForm(printed: string, form: string): string | null {
  const units = lettersWithMarks(printed);
  const formLetters = [...form.normalize('NFC')];
  const wanted = formLetters.map((char) => (char === 'ى' ? 'ي' : char));
  let at = -1;
  let shared = 0;
  for (let start = 0; start < units.length; start++) {
    let run = 0;
    while (run < wanted.length && units[start + run]?.letter === wanted[run]) run++;
    if (run > shared) [at, shared] = [start, run];
  }
  if (shared < 2) return null;
  // The form's own letters (its ى, not the print's ي before a pronoun), each with the print's marks.
  const kept = formLetters.slice(0, shared).map((letter, i) => letter + units[at + i]!.marks);
  return [...kept, ...formLetters.slice(shared)].join('');
}

/** The vowelled forms a definition's HTML names as this page's own word (its links to itself, kept or nested). */
function ownForms(html: string): string[] {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const linked = [...body.querySelectorAll(OWN_FORM_LINKS)].map((el) => el.textContent?.trim() ?? '');
  const nested = [...body.querySelectorAll<HTMLElement>('[data-own-forms]')].flatMap((el) => (el.dataset.ownForms ?? '').split('|'));
  return [...linked, ...nested].filter(Boolean);
}

/** What else a shorter form's print says about the word (see lookup.ts). */
export interface PrintRules {
  /** The last vowel must agree too: the form came after the future's سَ, so it is a present ending in -u. */
  strictEnd?: boolean;
  /** No verb: the form came with ـي "my", which is written onto nouns and prepositions; a verb takes ـنِي "me". */
  noVerbs?: boolean;
}

/**
 * The sections that may be about the printed word, read from the page with their headwords (Section.headword).
 *
 * - A definition naming vowelled forms of this page's word (a form-of line) is kept when one of them agrees with the
 *   print: أَنَّكِ is none of أنك's أَنِكْ and أُنَكْ, a vulgar verb's forms.
 * - Any other definition is about its part of speech's headword, and is kept when the headword agrees with the print
 *   (or the page gave none): شَعْرِ is the noun شَعْر "hair", not the verb شَعَرَ "to know" or the noun شِعْر
 *   "poetry"; بَعْدَ is the preposition, not the verb بَعُدَ "to be distant".
 * - With `noVerbs`, verb sections go; with `strictEnd`, the last vowel must agree too (PrintRules).
 * - Sections left empty go. When nothing is left the page has no entry for the printed word, and the lookup goes on
 *   to its other forms: مِنِّي is not مَنِيّ "semen" or مَنَى "to test" on the page مني, but مِنْ "from" with ـي.
 */
export function sectionsForPrint(sections: Section[], printed: string, { strictEnd = false, noVerbs = false }: PrintRules = {}): Section[] {
  return sections.flatMap((section) => {
    if (noVerbs && /^verb$/iu.test(section.partOfSpeech)) return [];
    const itsWord = section.headword === undefined || vowelsAgree(printed, section.headword, { strictEnd });
    const definitions = section.definitions.filter((html) => {
      const forms = ownForms(html);
      return forms.length > 0 ? forms.some((form) => vowelsAgree(printed, form, { strictEnd })) : itsWord;
    });
    return definitions.length > 0 ? [{ ...section, definitions }] : [];
  });
}
