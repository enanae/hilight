/**
 * Arabic news text often writes a bare alif where the dictionary writes alif with hamza: الى for إلى "to", انتاج for
 * إنتاج "production", الاعوام for الأعوام "the years". Ten words on 14 Dec 2026's held-out Arabic text showed nothing
 * for this alone. A word the table of forms does not know is tried with hamza on its first alif, at the word's start or
 * after the letters joined before a word (the article, and, so, with, for, like). A word the table knows is never
 * changed.
 *
 * Everyday text also does the opposite and writes a hamza the dictionary has not: الإجتماع for الاجتماع "the meeting",
 * إتصال for اتصال "call" (requests to a telephone, 26 Dec 2026). A word the table does not know is tried without it.
 *
 * Which spelling is meant (round 15 check on new text, 15 Dec 2026):
 *  - A spelling that is a dictionary word of its own comes first: الى is إلى, not ألى, a form of ألوة "aloe".
 *  - Spellings that are forms of different words leave the word as it is: الاخرين is الآخرين "the others", but the table
 *    also has الأخرين from أخر "to delay", and a wrong definition is worse than none.
 *  - A word of three letters or fewer is too short to guess at: اير in "اير فرانس" (Air France) would be أير. Only the
 *    common short words in SHORT are read, with أن "that" + a pronoun (انه, اننا), which could be read both ways.
 */

/** What may be joined before a word: the article and the one-letter words, alone or together. */
const JOINED_BEFORE = ['', 'ال', 'و', 'ف', 'ب', 'ل', 'ك', 'وال', 'فال', 'بال', 'كال', 'لل', 'وب', 'ول', 'فب', 'فل', 'وبال', 'وكال', 'ولل', 'فلل'];

/** The alif with hamza a bare alif may stand for, likeliest first. */
const HAMZA_ALIFS = ['أ', 'إ', 'آ'];

/** Common words news text writes without hamza, short or read both ways (أنه "that he" and إنه "indeed he"). */
const SHORT: Readonly<Record<string, string>> = {
  'الى': 'إلى', 'اذا': 'إذا', 'اذ': 'إذ', 'او': 'أو', 'اي': 'أي', 'اى': 'أي', 'اين': 'أين', 'انا': 'أنا', 'ام': 'أم', 'اول': 'أول', 'امس': 'أمس', 'الا': 'إلا',
  'انه': 'أنه', 'انها': 'أنها', 'اننا': 'أن', 'انهم': 'أن', 'ان': 'أن', 'فى': 'في', 'احدى': 'إحدى',
};

/**
 * The dictionary's spelling of one of the common words news text writes without hamza (SHORT), or undefined. It is
 * read before the table of forms, which takes some of them for rarer words: امس "yesterday" for a form of مسى "to
 * become evening", ام "or" for ال, انه "that he" for نهى (new text, 15 Dec 2026). فى is في "in", written with the
 * dotless ya.
 */
export function shortSpelling(key: string): string | undefined {
  return Object.hasOwn(SHORT, key) ? SHORT[key] : undefined;
}

/** What stands before an alif that everyday text writes إ for no reason: nothing, or the article. After "and" it is another word's: وإلى is "and to". */
const BEFORE_HAMZA_TOO_MANY = /^(?:.*(?:ال|لل))?$/u;

/** The spellings `key` may stand for, with hamza or without, in the order to try them. */
export function hamzaSpellings(key: string): string[] {
  const spellings: string[] = [];
  for (const before of JOINED_BEFORE) {
    if (!key.startsWith(before)) continue;
    const alif = key[before.length] ?? '';
    const after = key.slice(before.length + 1);
    if (alif === 'إ' && BEFORE_HAMZA_TOO_MANY.test(before)) spellings.push(`${before}ا${after}`);
    if (alif !== 'ا') continue;
    // The alif of the article itself is no hamza: "ال" + word.
    if (before === '' && after.startsWith('ل') && after.length > 2) continue;
    for (const withHamza of HAMZA_ALIFS) spellings.push(before + withHamza + after);
  }
  return spellings;
}

/** Whether `spelling` is `key` without its hamza. */
const lostHamza = (key: string, spelling: string): boolean => key !== spelling && key.replace('إ', 'ا') === spelling;

/**
 * The spelling with another first alif the table reads `key` as, or null. `forms` gives the table's dictionary forms of a spelling
 * (null when it does not know it, [] when it is a dictionary word with no other). A hamza is written by mistake only onto
 * a word that starts with an alif: إنهم "indeed they" is no form of نهم "greedy", nor the name إلدون of دون "without".
 * Version 2.5.0 left every hamza as it was (`asIn2_5`).
 */
export function withHamza(key: string, forms: (spelling: string) => string[] | null, { asIn2_5 = false }: { asIn2_5?: boolean } = {}): string | null {
  const short = SHORT[key];
  if (short !== undefined) return forms(short) !== null ? short : null;
  if ([...key].length <= 3) return null;
  const isMeant = (spelling: string, found: string[] | null): boolean => {
    if (found === null || !lostHamza(key, spelling)) return found !== null;
    return !asIn2_5 && (found.length === 0 || found[0]!.startsWith('ا'));
  };
  const known = hamzaSpellings(key).filter((spelling) => isMeant(spelling, forms(spelling)));
  const own = known.find((spelling) => { const found = forms(spelling)!; return found.length === 0 || found.includes(spelling); });
  if (own !== undefined) return own;
  const lemmas = new Set(known.map((spelling) => forms(spelling)![0]));
  return lemmas.size === 1 ? known[0]! : null;
}

/**
 * The spelling with ي for a word news text ends with the dotless ى, as Egyptian print does: البريطانى for البريطاني
 * "the British", الذى for الذي "who, which" (new text, 15 Dec 2026: six such words in 150 showed nothing). Null for a
 * word that does not end so.
 */
export function withFinalYa(key: string): string | null {
  return key.length > 2 && key.endsWith('ى') ? `${key.slice(0, -1)}ي` : null;
}
