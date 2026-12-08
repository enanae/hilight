/**
 * Korean nouns without the particle that running text attaches to them
 * (해리는 → 해리, 돈을 → 돈). Only one trailing particle is removed. Verb and
 * adjective endings (들으셨잖아요) are not handled: they change the stem and
 * need a morphological analyser.
 */

/** Which final the syllable before a particle must have: a consonant, a vowel (no final), or either. */
type After = 'consonant' | 'vowel' | 'any';

/** Particles with the final they follow; 로 also follows ㄹ, so it is listed as `vowel` and handled below. */
const PARTICLES: [particle: string, after: After][] = [
  // The copula 이다 written onto a noun: 사람이라, 형님이라니, 형님이란 (after a vowel it drops its 이, and is left).
  ['이라니', 'consonant'],
  ['이라고', 'consonant'],
  ['이라', 'consonant'],
  ['이란', 'consonant'],
  ['에서', 'any'],
  ['에게', 'any'],
  ['한테', 'any'],
  ['으로', 'consonant'],
  ['부터', 'any'],
  ['까지', 'any'],
  ['처럼', 'any'],
  ['보다', 'any'],
  ['이나', 'consonant'],
  ['이랑', 'consonant'],
  ['하고', 'any'],
  ['은', 'consonant'],
  ['는', 'vowel'],
  ['이', 'consonant'],
  ['가', 'vowel'],
  ['을', 'consonant'],
  ['를', 'vowel'],
  ['에', 'any'],
  ['의', 'any'],
  ['도', 'any'],
  ['로', 'vowel'],
  ['와', 'vowel'],
  ['과', 'consonant'],
  ['만', 'any'],
  ['나', 'vowel'],
  ['랑', 'vowel'],
  ['께', 'any'],
];

const FIRST_SYLLABLE = 0xac00;
const LAST_SYLLABLE = 0xd7a3;
const FINALS = 28;
const RIEUL = 8;

/** The final consonant index of a Hangul syllable (0 for none), or null for any other character. */
function finalOf(char: string): number | null {
  const code = char.codePointAt(0) ?? 0;
  return code >= FIRST_SYLLABLE && code <= LAST_SYLLABLE ? (code - FIRST_SYLLABLE) % FINALS : null;
}

/** Whether the particle may follow a stem that ends in `last`; a stem ending in another script accepts any particle. */
function agrees(particle: string, after: After, last: string): boolean {
  const final = finalOf(last);
  if (final === null || after === 'any') return true;
  if (particle === '로') return final === 0 || final === RIEUL;
  if (particle === '으로') return final !== 0 && final !== RIEUL;
  return after === 'vowel' ? final === 0 : final !== 0;
}

/**
 * The word without one trailing particle, longest particle first, keeping at
 * least one syllable. A particle whose form does not fit the syllable before
 * it (가 after a final consonant, 을 after a vowel) is not removed, so
 * 아이나 gives 아이 and not 아.
 */
export function withoutParticle(word: string): string[] {
  const forms: string[] = [];
  for (const [particle, after] of PARTICLES) {
    if (!word.endsWith(particle)) continue;
    const stem = word.slice(0, -particle.length);
    const last = [...stem].pop();
    if (last && agrees(particle, after, last) && !forms.includes(stem)) forms.push(stem);
  }
  return forms;
}

/**
 * Nouns that Korean writes onto another noun, which the dictionary seldom has as one word: 가 "edge" (연못가, by the
 * pond), 들 for more than one (사람들), and the places 속, 안, 위, 밑, 옆, 앞, 뒤 (물속, 책상 위 written together).
 * 가 here follows any syllable, unlike the particle 가.
 */
const ATTACHED_NOUNS = ['가', '들', '속', '안', '위', '밑', '옆', '앞', '뒤'];
/** Syllables the noun before an attached noun keeps, so that 사과 is never read as 사 + 과. */
const MIN_HEAD_SYLLABLES = 2;

/** The word without one attached noun at its end (연못가 → 연못), when at least two syllables are left. */
function withoutAttachedNoun(word: string): string[] {
  const syllables = [...word];
  const last = syllables.at(-1);
  if (!last || !ATTACHED_NOUNS.includes(last) || syllables.length - 1 < MIN_HEAD_SYLLABLES) return [];
  return [syllables.slice(0, -1).join('')];
}

/**
 * The polite suffix 님, which Korean writes onto a noun to speak of it with respect: 해님 "the sun" (said to it in a
 * tale), 달님, 별님. The dictionary lists the common ones with a person (선생님) but seldom the rest, so the noun
 * without it is looked up when the whole has no entry. At least one syllable is left: 해님 → 해.
 */
const POLITE_SUFFIX = '님';

function withoutPoliteSuffix(word: string): string[] {
  return word.endsWith(POLITE_SUFFIX) && [...word].length > 1 ? [word.slice(0, -POLITE_SUFFIX.length)] : [];
}

/**
 * Other forms of a Korean word, likeliest first: the word without its particle (연못가에서 → 연못가), then without
 * an attached noun as well (→ 연못), then without the polite suffix 님 (해님께 → 해님 → 해), for the dictionary entry
 * when the longer form has none.
 */
export function koreanForms(word: string): string[] {
  const stems = withoutParticle(word);
  const whole = [word, ...stems];
  return [...stems, ...whole.flatMap(withoutAttachedNoun), ...whole.flatMap(withoutPoliteSuffix)];
}
