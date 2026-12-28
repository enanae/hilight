/**
 * Pronouns after a Portuguese verb, for the word panel's row of parts: viu-a is viu + -a "it, her", comê-lo is comê +
 * -lo "it, him". The page cuts the text at the hyphen, so that the verb and the pronoun can each be pressed and each
 * keep the level the reader gave them. The row for the verb reads the pronoun in the text after it (28 Dec 2026:
 * until then it waited for a word printed with its hyphen, which the page never gives, and appeared for 0 of 25).
 */
import type { WordPart } from '../families/word-parts';
import { isFormOf } from '../forms/registry';
import { joinedPronounsOf } from '../languages/words';

export interface VerbAndPronouns {
  /** The verb's own form in full, for the tables of forms: comer for the comê of comê-lo, vimos for the vimo of vimo-lo. */
  verbForm: string;
  /** The verb as printed, then each pronoun with what it stands for. */
  parts: WordPart[];
}

/** One or two pronouns right after the verb (dá-se-lhe). One followed by more is inside the verb: dir-lhe-ei. */
const PRONOUNS_AFTER = /^[-\u2010\u2011](\p{L}+)(?:[-\u2010\u2011](\p{L}+))?(?![-\u2010\u2011]?\p{L})/u;
/** Before these the verb has lost its last r, s or z: comer + o is comê-lo, faz + o is fá-lo, vimos + o is vimo-lo. */
const AFTER_LOST_LETTER = /^l[oa]s?$/u;
const LOST_LETTERS = ['r', 'z', 's'];

/** After a verb in -m, -ão or -õe, os is written nos too: infectaram-nos is "they infected them" or "they infected us". */
const NASAL_THEN_NOS = /(?:m|[ãõ][eo])-nos$/u;

const withoutAccents = (word: string) => word.normalize('NFD').replace(/[\u0301\u0302]/gu, '').normalize('NFC');

/** The forms a verb printed before this pronoun can be, in full. */
function formsBefore(pronoun: string, printed: string): string[] {
  if (AFTER_LOST_LETTER.test(pronoun)) return LOST_LETTERS.flatMap((letter) => [withoutAccents(printed) + letter, printed + letter]);
  // Vamos loses its s before nos: vamo-nos.
  return pronoun === 'nos' ? [printed, `${printed}s`] : [printed];
}

/**
 * The verb and the pronouns printed after it. Null where none of them follows (segunda-feira), or where what stands
 * before the hyphen is no form of `verb`, the dictionary form the panel shows.
 */
export function pronounsAfterVerb(printed: string, after: string, verb: string): VerbAndPronouns | null {
  const joined = joinedPronounsOf('pt');
  const following = PRONOUNS_AFTER.exec(after.toLocaleLowerCase('pt'))?.slice(1).filter(Boolean);
  if (!joined || !following || !joined.infinitive.test(verb)) return null;
  const known = joined.pronouns.filter(([pronoun]) => following.includes(pronoun));
  if (known.length < following.length) return null;
  const verbForm = formsBefore(following[0]!, printed.toLocaleLowerCase('pt')).find((form) => isFormOf('pt', form, verb));
  if (!verbForm) return null;
  const meaningOf = new Map(known);
  if (NASAL_THEN_NOS.test(`${verbForm}-${following[0]!}`)) meaningOf.set('nos', 'us, to us, them');
  return { verbForm, parts: [{ text: printed, meaning: null }, ...following.map((pronoun) => ({ text: `-${pronoun}`, meaning: meaningOf.get(pronoun)! }))] };
}
