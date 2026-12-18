/**
 * The small words Finnish writes onto the end of a word, for the word panel's row of parts (Ane, 18 Dec 2026):
 * talossanikin "in my house too" is talossa "in a house" + -ni "my" + -kin "too". What the case adds comes from the
 * form tables (form-meaning.ts), for the word without these; this names the endings after it.
 */
import type { WordPart } from '../families/word-parts';
import { formTable, lookUpForms } from '../forms/registry';

/** Particles written onto the end, longest first, with what they add. */
const PARTICLES: [ending: string, meaning: string][] = [
  ['kaan', 'either, even, after a “not”'],
  ['kään', 'either, even, after a “not”'],
  ['kin', 'too, also'],
  ['han', 'you know'],
  ['hän', 'you know'],
  ['ko', 'makes it a question'],
  ['kö', 'makes it a question'],
];

/** Endings for whose it is, longest first. */
const OWNERS: [ending: string, meaning: string][] = [
  ['nsa', 'his, her, their'],
  ['nsä', 'his, her, their'],
  ['mme', 'our'],
  ['nne', 'your (plural)'],
  ['ni', 'my'],
  ['si', 'your'],
];

/** The fewest letters left of the word once a particle is taken off (on|ko), and once an owner's ending is (koti|ni). */
const SHORTEST_BEFORE_PARTICLE = 2;
const SHORTEST_BEFORE_OWNER = 3;

export interface FinnishSplit {
  /** The word without the endings, as the form tables hold it (talossa). */
  core: string;
  /** The endings, in the order they are written. */
  ends: WordPart[];
}

/** Whether the table of forms gives `lemma` for `form`, or `form` is the lemma. */
function formOf(form: string, lemma: string): boolean {
  if (form === lemma) return true;
  const table = formTable('fi');
  const answer = table && lookUpForms(table, 'fi', form);
  return answer?.candidates.includes(lemma) === true;
}

/**
 * The word as printed without its particles and its ending for whose it is; null when it has none. `lemma` is never
 * cut, a verb's endings are never read as "your" or "our" (olisi, voimme: held-out check, 18 Dec 2026), and the word
 * left must be a form of the lemma in the table (hauskin is no hauska + -kin, vanhan no vanha + -han).
 */
export function finnishSplit(printed: string, lemma: string, partOfSpeech: string | null = null): FinnishSplit | null {
  let rest = printed.toLocaleLowerCase('fi');
  const base = lemma.toLocaleLowerCase('fi');
  const ends: WordPart[] = [];
  const cut = (list: [string, string][], shortest: number) => {
    if (rest === base) return false;
    const found = list.find(([ending]) => rest.endsWith(ending) && rest.length - ending.length >= shortest);
    if (!found) return false;
    rest = rest.slice(0, -found[0].length);
    ends.unshift({ text: `-${found[0]}`, meaning: found[1] });
    return true;
  };
  while (cut(PARTICLES, SHORTEST_BEFORE_PARTICLE));
  // -ksi is a case ending ("becoming"), not -si "your".
  if (!rest.endsWith('ksi') && !/verb/iu.test(partOfSpeech ?? '')) cut(OWNERS, SHORTEST_BEFORE_OWNER);
  return ends.length > 0 && formOf(rest, base) ? { core: rest, ends } : null;
}
