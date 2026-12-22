/**
 * Names written in Hangul, found in the whole book before its words are shown, so that each is one word and shows as a
 * name (Token.isName).
 *
 * A translated story spells foreign names in Hangul (아난시, 심베그위레, 마고즈위). Kiwi does not know them, so it either
 * keeps one as a noun it has never seen, or cuts it into words it does know: 아난시는 as the cry 아 "ah" + 난시
 * "astigmatism" + 는. A name read on its own is hard to tell from a rare word, but a book uses the same name many
 * times, each time with a particle after it (아난시는, 아난시가, 아난시에게), and that is what this file reads.
 *
 * A word used once with a particle after it is a name when Kiwi reads it as a proper noun it has never seen (템바는), or
 * cuts it with a particle inside it (자네 + -ㄹ + 레 + 가 for 자넬레가). Otherwise a word at the start of a word between
 * spaces is a name when the book has it at least twice, at least once with a particle after it, and either:
 * - Kiwi met it as a noun it does not know (KiwiMorpheme.unknown) somewhere in the book: Kiwi's dictionary has every
 *   common word, so a noun it has never seen that comes back with particles is a name; or
 * - it comes three times or more, with at least two different particles, and Kiwi cuts it into pieces that are not all
 *   nouns in at least half of those places (아 "ah" + 난시): an ordinary noun is one known piece, or nouns only when it
 *   is a compound.
 *
 * Once found, every word that is a name followed by nothing or by particles is read as the name whole (one NNP
 * morpheme) and its particles, whatever Kiwi made of it in that sentence.
 */
import type { KiwiMorpheme } from './korean-kiwi';

/**
 * Kiwi's own numbers for its morphemes start with one stand-in per tag, which it gives a word it does not know (a noun
 * it guesses, a run of Latin letters); every morpheme of its dictionary has a number past them.
 */
export const KIWI_FIRST_KNOWN = 64;

/** Whether one of Kiwi's morphemes is a Hangul noun it does not know, by its number. */
export function unknownNoun(morphId: number, tag: string, str: string): boolean {
  return morphId < KIWI_FIRST_KNOWN && (tag === 'NNG' || tag === 'NNP') && /^\p{P}?[가-힣]+$/u.test(str);
}

/** One of Kiwi's morphemes as Kiwi gives it (it gives more, which is not read). */
export interface KiwiAnswer {
  str: string;
  tag: string;
  position: number;
  length: number;
  morphId?: number;
}

/**
 * The form of what kiwiMorphemes gives, for the splits kept on the device (kept-splits.ts): raise it whenever
 * kiwiMorphemes or unknownNoun changes what they give, so that books are split afresh.
 */
export const KIWI_PIECES_VERSION = 1;

/** What tools read of a Kiwi morpheme (KiwiMorpheme, with `unknown` from Kiwi's own number for it). */
export function kiwiMorphemes(kiwi: { tokenize(text: string): KiwiAnswer[] }, text: string): KiwiMorpheme[] {
  return kiwi.tokenize(text).map(({ str, tag, position, length, morphId }) => ({ str, tag, position, length, ...(morphId !== undefined && unknownNoun(morphId, tag, str) && { unknown: true as const }) }));
}

/** The particles that may follow a name, and their tags; a name may carry up to two (아난시에게는, 라힘하고도). */
const PARTICLES: Readonly<Record<string, string>> = {
  이: 'JKS',
  가: 'JKS',
  께서: 'JKS',
  을: 'JKO',
  를: 'JKO',
  의: 'JKG',
  에게: 'JKB',
  에게서: 'JKB',
  한테: 'JKB',
  한테서: 'JKB',
  께: 'JKB',
  에: 'JKB',
  에서: 'JKB',
  으로: 'JKB',
  로: 'JKB',
  처럼: 'JKB',
  보다: 'JKB',
  만큼: 'JKB',
  으로서: 'JKB',
  로서: 'JKB',
  아: 'JKV',
  야: 'JKV',
  와: 'JC',
  과: 'JC',
  하고: 'JC',
  이랑: 'JC',
  랑: 'JC',
  은: 'JX',
  는: 'JX',
  도: 'JX',
  만: 'JX',
  까지: 'JX',
  부터: 'JX',
  조차: 'JX',
  마저: 'JX',
  밖에: 'JX',
};

const HANGUL_RUN = /[가-힣]+/gu;

/** A verb's stem before an ending that looks like a particle (그르렁거리는, 조우하는): no name. */
const VERB_STEM = /(?:거리|하)$/u;

/** The most letters two particles take (한테서 + 까지). */
const LONGEST_TAIL = 2 * Math.max(...Object.keys(PARTICLES).map((particle) => particle.length));

/** Particles that come only after a final consonant (책이, 책은), and those that come only after a vowel (나무가, 나무는). */
const AFTER_CONSONANT = new Set(['이', '은', '을', '과', '아', '으로', '으로서', '으로써', '이랑', '이나', '이라도', '이야', '이여']);
const AFTER_VOWEL = new Set(['가', '는', '를', '와', '야', '로', '로서', '로써', '랑', '나', '라도', '여']);

/** Whether a Hangul syllable ends in a consonant, and whether that consonant is ㄹ (로 follows ㄹ like a vowel). */
function finalOf(syllable: string): 'none' | 'rieul' | 'other' {
  const code = syllable.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return 'none';
  const final = code % 28;
  return final === 0 ? 'none' : final === 8 ? 'rieul' : 'other';
}

/** Whether a particle may follow a word ending in `syllable` (Korean picks 이/가, 은/는, 을/를... by the sound before). */
function fitsAfter(particle: string, syllable: string): boolean {
  const final = finalOf(syllable);
  if (final === 'none') return !AFTER_CONSONANT.has(particle);
  if (final === 'rieul' && /^으?로/u.test(particle)) return particle.startsWith('로');
  return !AFTER_VOWEL.has(particle);
}

/**
 * The particles a text is made of, in order, or null when it is not one or two particles. With `before` (the
 * syllable the tail follows), the first particle must suit its sound: 알렉시티미아 is not 알렉시티미 + 아.
 */
export function particlesOf(tail: string, before?: string): string[] | null {
  if (tail === '') return [];
  const fits = (first: string) => before === undefined || fitsAfter(first, before);
  if (PARTICLES[tail] && fits(tail)) return [tail];
  for (let cut = tail.length - 1; cut > 0; cut--) {
    const first = tail.slice(0, cut);
    const second = tail.slice(cut);
    if (PARTICLES[first] && PARTICLES[second] && fits(first)) return [first, second];
  }
  return null;
}

interface Run {
  text: string;
  start: number;
  morphemes: KiwiMorpheme[];
}

/** The words between spaces of a text, as runs of Hangul, each with Kiwi's morphemes inside it (in order). */
function hangulRuns(text: string, morphemes: readonly KiwiMorpheme[]): Run[] {
  const sorted = [...morphemes].sort((a, b) => a.position - b.position);
  const runs: Run[] = [];
  let from = 0;
  for (const match of text.matchAll(HANGUL_RUN)) {
    const start = match.index;
    const end = start + match[0].length;
    while (from < sorted.length && sorted[from]!.position + sorted[from]!.length <= start) from++;
    const inside: KiwiMorpheme[] = [];
    for (let i = from; i < sorted.length && sorted[i]!.position < end; i++) if (sorted[i]!.position + sorted[i]!.length > start) inside.push(sorted[i]!);
    runs.push({ text: match[0], start, morphemes: inside });
  }
  return runs;
}

/** What the book shows of one word that may be a name: how often it comes, and how Kiwi read it each time. */
interface Evidence {
  uses: number;
  particles: Set<string>;
  /** Read as a noun Kiwi does not know. */
  unknown: number;
  /**
   * Read as a proper noun Kiwi knows (해리). Kiwi also files nouns such as 하마 "hippo" so, so this counts for a name
   * only where Kiwi cuts the same word oddly elsewhere in the book (해리 as 하 + -어 + 리).
   */
  proper: number;
  /** Read as words Kiwi knows: one (어디), a compound (꿀 + 잡이 + 새), a verb and its endings (싶 + 지 + 는). */
  known: number;
  /** Cut into pieces no word is made of (see oddlyCut). */
  odd: number;
  /** Read so that it can only be a name (see readingOf), which once is enough. */
  strong: number;
}

/**
 * How Kiwi read the first `length` letters of a run: as a noun it does not know, oddly, or as words it knows (one, a
 * compound, a verb with its endings); and whether what follows is particles to Kiwi too (and not 하고 "and does").
 */
function readingOf(run: Run, length: number): { reading: 'unknown' | 'proper' | 'known' | 'odd' | 'other'; particles: boolean; strong?: true } {
  const end = run.start + length;
  const inside = run.morphemes.filter((m) => m.position < end);
  const after = run.morphemes.filter((m) => m.position >= end);
  const particles = after.every((m) => m.tag.startsWith('J'));
  // A noun Kiwi does not know, perhaps with a particle it took for part of it (진질레와) or a dash before it (-칸야다).
  const first = inside[0];
  if (first?.unknown && first.position <= run.start && first.position + first.length >= end) {
    const glued = particlesOf(first.str.slice(length - (run.start - first.position)), run.text[length - 1]);
    const withParticles = (inside.length === 1 && particles && after.length > 0) || (glued !== null && glued.length > 0);
    // A proper noun Kiwi has never seen, with a particle after it: a name even the first time (템바는).
    return { reading: 'unknown', particles: inside.length === 1 && particles, ...(first.tag === 'NNP' && withParticles && { strong: true as const }) };
  }
  if (inside.some((m) => m.position + m.length > end)) return { reading: 'other', particles: false };
  // A proper noun Kiwi knows, whole (해리, read elsewhere in the book as 하 + -어 + 리 "해 + 리"): a name reading too.
  if (inside.length === 1 && first?.tag === 'NNP' && first.position === run.start && first.length === length && /\p{Script=Hangul}{2}/u.test(first.str)) return { reading: 'proper', particles };
  if (inside.some((m) => m.unknown)) return { reading: 'other', particles };
  // A particle inside a word, with more of it after (자네 + -ㄹ + 레 + 가 for 자넬레가): no word is cut so.
  const particleInside = inside.slice(0, -1).some((m) => m.tag.startsWith('J')) && after.length > 0 && particles;
  if (particleInside) return { reading: 'odd', particles, strong: true };
  return { reading: oddlyCut(inside, after.length > 0 && particles) ? 'odd' : 'known', particles };
}

/**
 * Whether Kiwi's pieces for a word are ones no ordinary word is made of: a cry or a linking adverb inside it, with a
 * particle after it (아 "ah" + 난시 + 는), a particle or linking ending before a noun, or three or more pieces of one syllable each, ending on a noun (진 + 질 + 레; not 있 + 었 + 음).
 */
function oddlyCut(inside: readonly KiwiMorpheme[], particleAfter: boolean): boolean {
  // A particle or a linking ending with a noun after it inside one word: 그리핀 + 도 + 르, 하 + -어 + 그리드 for 해그리드.
  if (inside.some((m, i) => (m.tag.startsWith('J') || m.tag === 'EC') && /^NN/.test(inside[i + 1]?.tag ?? ''))) return true;
  if (inside.length >= 3 && inside.every((m) => m.length <= 1) && /^NN/.test(inside.at(-1)!.tag)) return true;
  return particleAfter && inside.some((m) => m.tag === 'IC' || m.tag === 'MAJ');
}

/** Whether a word ends in particles, with two syllables or more before them. */
function endsLikeParticle(word: string): boolean {
  for (let cut = 2; cut < word.length; cut++) if (particlesOf(word.slice(cut))?.length) return true;
  return false;
}

/**
 * Whether a word is a shorter word that comes more often with a particle written onto it, which Kiwi took for part of
 * a noun it does not know (말름셰핑에, 칼손에게, and 플렌으 of 플렌으로); a name that ends like a particle
 * (안디스와) comes as often as the word without that ending, as that word is never used alone.
 */
function gluedParticle(word: string, evidence: ReadonlyMap<string, Evidence>): boolean {
  const uses = evidence.get(word)?.uses ?? 0;
  for (let cut = 1; cut < word.length; cut++) {
    const ending = word.slice(cut);
    if ((particlesOf(ending) || ending === '으') && (evidence.get(word.slice(0, cut))?.uses ?? 0) > uses) return true;
  }
  return false;
}

/** The names of a book (see the top of this file); found anew with each book, and kept for the books read after it. */
export class KoreanNames {
  private readonly names = new Set<string>();
  private evidence = new Map<string, Evidence>();

  has(word: string): boolean {
    return this.names.has(word);
  }

  get size(): number {
    return this.names.size;
  }

  /** Read a book's texts and Kiwi's morphemes for each, and keep the names found; returns those new to this list. */
  learn(texts: readonly string[], pieces: readonly (readonly KiwiMorpheme[])[]): string[] {
    this.observe(texts, pieces);
    return this.settle();
  }

  /** Take note of how texts of the book use each word that may be a name (a book comes in parts, as Kiwi splits it). */
  observe(texts: readonly string[], pieces: readonly (readonly KiwiMorpheme[])[]): void {
    const of = (word: string) => {
      let found = this.evidence.get(word);
      if (!found) this.evidence.set(word, (found = { uses: 0, particles: new Set(), unknown: 0, proper: 0, known: 0, odd: 0, strong: 0 }));
      return found;
    };
    texts.forEach((text, i) => {
      for (const run of hangulRuns(text, pieces[i] ?? [])) {
        for (let length = Math.max(1, run.text.length - LONGEST_TAIL); length <= run.text.length; length++) {
          const particles = particlesOf(run.text.slice(length), run.text[length - 1]);
          if (!particles) continue;
          const found = of(run.text.slice(0, length));
          found.uses++;
          const { reading, particles: readAsParticles, strong } = readingOf(run, length);
          if (strong) found.strong++;
          if (particles.length > 0 && (readAsParticles || strong)) found.particles.add(particles.join('+'));
          if (reading !== 'other') found[reading]++;
        }
      }
    });
  }

  /** The names found so far, to keep with a book's splits (kept-splits.ts). */
  kept(): string[] {
    // In one order, whatever order the names were learnt in: the same names are the same key (PreparedAnalyser.key).
    return [...this.names].sort();
  }

  /** Take back names kept with a book's splits. */
  restore(kept: unknown): void {
    if (Array.isArray(kept)) for (const name of kept) if (typeof name === 'string') this.names.add(name);
  }

  /** Keep the names the texts noted since the last call show; returns those new to this list. */
  settle(): string[] {
    const evidence = this.evidence;
    this.evidence = new Map();
    const added: string[] = [];
    for (const [word, found] of evidence) {
      if (word.length < 2 || found.particles.size === 0 || this.names.has(word) || VERB_STEM.test(word) || gluedParticle(word, evidence)) continue;
      // Used once: only where Kiwi's reading can only be a name, and never one it knows.
      // and not where it ends like a particle itself (접수만으로, 어디엔가 "somewhere"): Kiwi took a word with its
      // particles for one name it does not know.
      const once = found.strong > 0 && found.known === 0 && !endsLikeParticle(word);
      if (found.uses < 2 && !once) continue;
      const named = found.unknown + (found.odd > 0 ? found.proper : 0);
      const unknown = named > found.known;
      const often = found.uses >= 3 && found.particles.size >= 2 && (found.odd + named) * 2 >= found.uses;
      if (unknown || often || once) added.push(word);
    }
    for (const word of added) this.names.add(word);
    return added;
  }

  /**
   * Kiwi's morphemes for a text with every name kept whole: a word between spaces that is a name, alone or with its
   * particles, becomes the name as one NNP morpheme and the particles after it. The longest name wins.
   */
  wholeNames(text: string, morphemes: readonly KiwiMorpheme[]): KiwiMorpheme[] {
    if (this.names.size === 0) return [...morphemes];
    let out: KiwiMorpheme[] = [...morphemes];
    for (const run of hangulRuns(text, morphemes)) {
      const name = this.nameAt(run.text);
      if (name === null) continue;
      const nameEnd = run.start + name.length;
      const kiwiTail = run.morphemes.filter((m) => m.position >= nameEnd);
      const keepsTail = !run.morphemes.some((m) => m.position < nameEnd && m.position + m.length > nameEnd) && kiwiTail.every((m) => m.tag.startsWith('J'));
      const tail = keepsTail ? kiwiTail : particleMorphemes(run.text.slice(name.length), nameEnd);
      const own = new Set(run.morphemes);
      out = out.filter((m) => !own.has(m));
      out.push({ str: name, tag: 'NNP', position: run.start, length: name.length }, ...tail);
    }
    return out.sort((a, b) => a.position - b.position);
  }

  private nameAt(word: string): string | null {
    for (let length = word.length; length >= 2; length--) {
      const head = word.slice(0, length);
      if (this.names.has(head) && particlesOf(word.slice(length), head.at(-1))) return head;
    }
    return null;
  }
}

/** The particles of a name's tail as morphemes, starting at `position`. */
function particleMorphemes(tail: string, position: number): KiwiMorpheme[] {
  const morphemes: KiwiMorpheme[] = [];
  for (const particle of particlesOf(tail) ?? []) {
    morphemes.push({ str: particle, tag: PARTICLES[particle]!, position, length: particle.length });
    position += particle.length;
  }
  return morphemes;
}
