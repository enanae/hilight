/**
 * What Indonesian writes onto a word, for the word panel's row of parts: bukunya "his book" is buku + -nya, diambilnya
 * "was taken by him" is di- + ambil + -nya, anak-anak "children" is anak + -anak. The lookup already finds the
 * dictionary form (src/forms/indonesian-words.ts); this names what stands around it. The verb's front me- is left out:
 * it only says that the subject acts, which the English definition does already.
 */
import { OWNERS, PARTICLES, PASSIVE, SPEAKERS, activeSpellings } from '../forms/indonesian-words';
import type { WordPart } from '../families/word-parts';

/** -nya, -ku and -mu after a noun, after a verb whose subject acts, and after a verb with di- (the one who does it). */
const OWNER_MEANINGS: Readonly<Record<'noun' | 'active' | 'passive', Readonly<Record<string, string>>>> = {
  noun: { nya: 'his, her, its, the', ku: 'my', mu: 'your' },
  active: { nya: 'him, her, it', ku: 'me', mu: 'you' },
  passive: { nya: 'by him, by her', ku: 'by me', mu: 'by you' },
};
/** A verb with me- in front acts on something, so -nya after it is "him, her, it"; after others (naiknya "the rise of it") it is "its". */
const TAKES_OBJECT = /^me/u;
/** -kah and -tah ask; -lah and -pun have several uses, of which the plainest is named. */
const PARTICLE_MEANINGS: Readonly<Record<string, string>> = { kah: 'asks a question', tah: 'asks a question', lah: 'stresses the word', pun: 'also, even' };
const SPEAKER_MEANINGS: Readonly<Record<string, string>> = { ku: 'I', kau: 'you' };
const PASSIVE_MEANING = 'is done, was done';
const PLURAL_MEANING = 'more than one';

interface Ends {
  core: string;
  owner: string | null;
  particle: string | null;
}

/** Each way to read the end of a word: nothing taken off, a particle, "his, my, your", or both. */
function readings(printed: string): Ends[] {
  const particles = [null, ...PARTICLES.filter((particle) => printed.endsWith(particle))];
  return particles.flatMap((particle) => {
    const rest = particle ? printed.slice(0, -particle.length) : printed;
    return [null, ...OWNERS.filter((owner) => rest.endsWith(owner))].map((owner) => ({ core: owner ? rest.slice(0, -owner.length) : rest, owner, particle }));
  });
}

interface Front {
  front: string | null;
  word: string;
  /** The word is written twice. */
  twice: boolean;
}

/** How the core is built on the dictionary form: as it is, with me-, di-, ku- or kau- in front, or written twice; null when it is not. */
function frontOf(core: string, lemma: string): Front | null {
  const verbs = [lemma, ...activeSpellings(lemma)];
  if (verbs.includes(core)) return { front: null, word: core, twice: false };
  if (core === `${lemma}-${lemma}`) return { front: null, word: lemma, twice: true };
  for (const front of [PASSIVE, ...SPEAKERS]) {
    const verb = core.startsWith(front) ? core.slice(front.length) : '';
    if (verb && (verb === lemma || activeSpellings(verb).includes(lemma))) return { front, word: verb, twice: false };
  }
  return null;
}

/** The parts of a printed word around its dictionary form `lemma`, or null when nothing is written onto it. */
export function indonesianPieces(printed: string, lemma: string, partOfSpeech: string | null = null): WordPart[] | null {
  const base = lemma.toLowerCase();
  for (const { core, owner, particle } of readings(printed.toLowerCase())) {
    const found = frontOf(core, base);
    if (!found || !(found.front || found.twice || owner || particle)) continue;
    const isVerb = /^verb$/iu.test(partOfSpeech ?? '') || found.front !== null;
    if (found.twice && isVerb) return null;
    const use = !isVerb || !(found.front || TAKES_OBJECT.test(found.word)) ? 'noun' : found.front === PASSIVE ? 'passive' : 'active';
    const parts: WordPart[] = [];
    if (found.front) parts.push({ text: `${found.front}-`, meaning: SPEAKER_MEANINGS[found.front] ?? PASSIVE_MEANING });
    parts.push({ text: found.word, meaning: null });
    if (found.twice) parts.push({ text: `-${found.word}`, meaning: PLURAL_MEANING });
    if (owner) parts.push({ text: `-${owner}`, meaning: OWNER_MEANINGS[use][owner]! });
    if (particle) parts.push({ text: `-${particle}`, meaning: PARTICLE_MEANINGS[particle]! });
    return parts;
  }
  return null;
}
