/**
 * Indonesian writes small words onto the ends and the front of others: "his, her, the" -nya, "my" -ku, "your" -mu, the
 * particles -lah, -kah, -tah and -pun, and "I" ku- and "you" kau- before a verb. A verb is written with me- when its
 * subject acts (menulis "to write") and with di- when the subject is acted on (ditulis "is written"), and most words
 * may be written twice (anak-anak "children"). Wiktionary has pages for the dictionary words, few for these forms, so a
 * spelling the table of forms does not know is read here as a form of a word it does know (24 Dec 2026).
 */

/** Particles after everything else: "even, whichever" -pun, a softer command or stress -lah, a question -kah and -tah. */
export const PARTICLES: readonly string[] = ['lah', 'kah', 'tah', 'pun'];
/** Whose it is, or who is acted on: "his, her, its, the", "my", "your". */
export const OWNERS: readonly string[] = ['nya', 'ku', 'mu'];
/** "I" and "you" written before a verb: kuambil "I take", kauambil "you take". */
export const SPEAKERS: readonly string[] = ['ku', 'kau'];
/** The verb whose subject is acted on. */
export const PASSIVE = 'di';

/** The fewest letters a word keeps once something is taken off its end ("ibuku" is ibu, but "buku" is no bu "ma'am"). */
const SHORTEST_BEFORE_ENDING = 3;
/** The fewest letters a verb keeps once its front is taken off. */
const SHORTEST_VERB = 3;

type IsWord = (word: string) => boolean;

/** What is left without the ending, or null where the ending is not there or too little is left. */
function without(word: string, ending: string): string | null {
  const stem = word.slice(0, -ending.length);
  return word.endsWith(ending) && stem.length >= SHORTEST_BEFORE_ENDING ? stem.replace(/-$/u, '') : null;
}

/** The word, then without a particle, then without "his, my, your" as well: fewest letters taken off first. */
function withoutEndings(word: string): string[] {
  const bare = PARTICLES.map((particle) => without(word, particle)).filter((stem) => stem !== null);
  const owned = [word, ...bare].flatMap((form) => OWNERS.map((owner) => without(form, owner)).filter((stem) => stem !== null));
  return [word, ...bare, ...owned];
}

/**
 * The verb with me- in front, as Indonesian spells it: the front takes an ending that suits the verb's first letter,
 * and k, p, s and t are swallowed by it (kirim: mengirim, pakai: memakai, sapu: menyapu, tulis: menulis). A word of
 * one syllable or a borrowed one may keep the letter (memproses), so that spelling follows.
 */
export function activeSpellings(verb: string): string[] {
  const rest = verb.slice(1);
  switch (verb[0]) {
    case 'k':
      return [`meng${rest}`, `meng${verb}`];
    case 'p':
      return [`mem${rest}`, `mem${verb}`];
    case 's':
      return [`meny${rest}`, `men${verb}`];
    case 't':
      return [`men${rest}`, `men${verb}`];
    case 'b':
    case 'f':
    case 'v':
      return [`mem${verb}`];
    case 'c':
    case 'd':
    case 'j':
    case 'z':
      return [`men${verb}`];
    case 'l':
    case 'm':
    case 'n':
    case 'r':
    case 'w':
    case 'y':
      return [`me${verb}`];
    default:
      return [`meng${verb}`];
  }
}

/** Whether a spelling is the verb made from `root`, with me- or di- in front and any ending: menumpuk from tumpuk, dimulai from mulai. */
export const isVerbFrom = (spelling: string, root: string): boolean =>
  root.length >= SHORTEST_VERB && spelling !== root && [`${PASSIVE}${root}`, ...activeSpellings(root)].some((verb) => spelling.toLowerCase().startsWith(verb));

/**
 * Whether the second half has everything the first has: then a front they seem to have belongs to the word, as a verb's
 * front stands on its first half only. Kunang-kunang "firefly" was read as ku- "I" and menang "to win" (26 Dec 2026).
 */
const isWholeSaidTwice = (word: string): boolean => /^(.+)-\1/u.test(word);

/** The dictionary word of a verb without its front: itself (ditulis: tulis), or the verb with me- (dimiliki: memiliki). */
const verbItself = (verb: string, isWord: IsWord): string | null => (verb.length < SHORTEST_VERB ? null : ([verb, ...activeSpellings(verb)].find(isWord) ?? null));

/** The verb of a spelling with di-, ku- or kau- in front, or of a bare verb the dictionary has only with me- (miliki: memiliki). */
function verbOf(word: string, isWord: IsWord): string | null {
  for (const front of [PASSIVE, ...SPEAKERS]) {
    const verb = word.startsWith(front) ? verbItself(word.slice(front.length), isWord) : null;
    if (verb) return verb;
  }
  return verbItself(word, isWord);
}

/**
 * The word of a spelling written twice: anak-anak is anak, and with a front or an ending on one half only, that half
 * is the word (berlari-lari: berlari; sayur-sayuran: sayur). Null where the halves are no doubling (non-Muslim).
 */
function onceOf(word: string): string | null {
  const [first = '', second = '', ...more] = word.split('-');
  if (!first || !second || more.length > 0) return null;
  // A verb's second half may lose its first letter to the front: menulis-nulis, memukul-mukul.
  return second.startsWith(first) || first.endsWith(second) ? first : null;
}

/** The dictionary word an Indonesian spelling is a form of, or null. `isWord`: whether the table of forms knows a word. */
export function indonesianWord(spelling: string, isWord: IsWord): string | null {
  for (const form of withoutEndings(spelling)) {
    const once = onceOf(form);
    for (const word of once ? [form, once] : [form]) {
      if (word !== spelling && isWord(word)) return word;
      const verb = isWholeSaidTwice(form) ? verbItself(word, isWord) : verbOf(word, isWord);
      if (verb && verb !== spelling) return verb;
    }
  }
  return null;
}
