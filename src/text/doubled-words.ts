/**
 * Doubled words: a word said twice, which adds something to it (interview round on the Languages page, 18 Dec 2026:
 * "the dictionary only had 看. I want the app to tell me that 看看 is 看 said twice and what that does"). Chinese 看看
 * and 想一想 "have a look, think a little", 高高兴兴 "very happy"; Thai เด็กๆ "the kids" and ช้าๆ "slowly", written
 * with the repeat mark ๆ; Vietnamese đo đỏ "reddish" and lành lạnh "a little cold", where the first syllable changes
 * its tone (and a final p, t, c or ch turns into m, n, ng or nh).
 *
 * The analysers mark such a word with an ending "form/TW" plus a letter for what the doubling adds (Token.endings), and
 * the word panel's row says it: "看 said twice: a little, give it a go". The form is what the row shows: the base word,
 * or for Thai the mark ๆ, which a reader has to learn to read. A Thai word's kind is known only once the dictionary has
 * answered, so its letter is left out and the panel picks the meaning by the definition shown.
 */

/** The tag of a doubled word's ending in Token.endings. */
export const DOUBLED_TAG = 'TW';

/** What saying a word twice adds, by the letter after the tag. */
const ADDS: Record<string, string> = {
  // A verb: 看看, 想一想, 研究研究.
  V: 'a little, give it a go',
  // A describing word: 慢慢, 高高兴兴.
  A: 'very, vividly',
  // A verb in four syllables (说说笑笑), a Thai verb (เดินๆ): over and over.
  R: 'again and again',
  // A noun of time or people: 天天 every day, 人人 everyone.
  E: 'every',
  // Chinese AABB cut into its characters (说说笑笑): Q takes its meaning from the definition's word type, as Thai does.
  // A Thai noun: เด็กๆ, เพื่อนๆ.
  N: 'more than one, as a group',
  // A Thai describing word: ช้าๆ slowly, ดีๆ properly.
  S: 'really, or done in that way',
  // Thai ต่างๆ: "various", not "really different".
  K: 'all kinds of, various',
  // A Vietnamese describing word with its first syllable changed: đo đỏ, lành lạnh.
  D: 'a little, somewhat',
};

/** The ending a doubled word is marked with: its base (or ๆ) and what the doubling adds, by letter (see ADDS). */
export function doubledEnding(form: string, adds: keyof typeof ADDS | 'Q' | ''): string {
  return `${form}/${DOUBLED_TAG}${adds}`;
}

/** Whether a Token.endings tag is a doubled word's. */
export function isDoubledTag(tag: string): boolean {
  return tag.startsWith(DOUBLED_TAG) && tag.length <= DOUBLED_TAG.length + 1;
}

/**
 * What the doubling adds, for the row: "said twice: a little, give it a go". `tag` is the ending's tag; a Thai one has no
 * letter, and takes its meaning from the word type of the definition shown (`partOfSpeech`, as Wiktionary names it).
 */
export function doubledMeaning(tag: string, partOfSpeech: string | null = null): string {
  const given = tag.slice(DOUBLED_TAG.length);
  const letter = given === 'Q' ? (/^verb/i.test(partOfSpeech ?? '') ? 'R' : 'A') : given || thaiLetter(partOfSpeech);
  const adds = ADDS[letter];
  return adds ? `said twice: ${adds}` : 'said twice';
}

function thaiLetter(partOfSpeech: string | null): string {
  const kind = (partOfSpeech ?? '').toLowerCase();
  if (kind.startsWith('noun') || kind === 'classifier' || kind === 'pronoun') return 'N';
  if (kind.startsWith('verb')) return 'R';
  if (kind.startsWith('adj') || kind.startsWith('adverb')) return 'S';
  return '';
}

// Vietnamese: the softer doubled word (đo đỏ, lành lạnh).

const GRAVE = '\u0300';
const ACUTE = '\u0301';
const TILDE = '\u0303';
const HOOK = '\u0309';
const DOT = '\u0323';
const TONE_MARKS = /[\u0300\u0301\u0303\u0309\u0323]/gu;

function toneOf(syllable: string): string {
  return syllable.normalize('NFD').match(TONE_MARKS)?.[0] ?? '';
}

function withoutTone(syllable: string): string {
  return syllable.normalize('NFD').replace(TONE_MARKS, '').normalize('NFC');
}

/** A final p, t, c or ch, and the sound the doubled syllable has in its place. */
const STOP_TO_NASAL: readonly [string, string][] = [
  ['ch', 'nh'],
  ['p', 'm'],
  ['t', 'n'],
  ['c', 'ng'],
];

/**
 * Whether `first` is `base` said again in the softer way: the same syllable, its tone level after a rising, falling or
 * broken one (đỏ: đo, tím: tim, khẽ: khe) and low after a heavy one (lạnh: lành, nhẹ: nhè), and a final stop turned into
 * its nasal (đẹp: đèm, khác: khang). Both in lower case.
 */
export function isSofterDouble(first: string, base: string): boolean {
  const baseTone = toneOf(base);
  if (![ACUTE, HOOK, TILDE, DOT].includes(baseTone)) return false;
  if (toneOf(first) !== (baseTone === DOT ? GRAVE : '')) return false;
  const plainBase = withoutTone(base);
  const plainFirst = withoutTone(first);
  if (plainFirst === plainBase) return true;
  return STOP_TO_NASAL.some(([stop, nasal]) => plainBase.endsWith(stop) && plainFirst === plainBase.slice(0, -stop.length) + nasal);
}
