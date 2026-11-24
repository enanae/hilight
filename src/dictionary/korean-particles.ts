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
