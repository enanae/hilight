/**
 * Older Norwegian spellings (12 Dec): books printed before the spelling reforms of 1907, 1917 and 1938, and Riksmål
 * books after them, spell many words the Danish way: gaa (gå), efter (etter), Gaden (gaten), kjøbte (kjøpte), mig
 * (meg), Mand (mann), gik (gikk), høi (høy). A word the form table does not know is tried in the modern spelling the
 * reforms gave it, change by change, and the first spelling the table knows is the word's.
 *
 * The changes are the reforms' own rules, each tried at each place it fits, up to three in one word; the fewest
 * changes win. Nothing is changed in a word the table knows (kald stays kald, not kall), and a change is only kept
 * when it ends in a word the table knows, so a name or a foreign word stays as it is.
 *
 * Older Danish (17 Dec): books printed before the reform of 1948 write å as aa (paa, Haaret, saa) and, as Norwegian
 * did, some verbs' past with -lde (skulde, vilde). Only those changes are Danish: the Norwegian ones above (efter,
 * mig, af) are today's Danish. The judges' missed Danish phrases in older novels were a fifth in these spellings.
 */

/** A change: what an older spelling has, what the modern one has, and where it may be (null: anywhere). */
interface Change {
  from: string;
  to: string;
  /** The letter before must be a vowel (soft consonants: gade, kjøbe, bog), or the change is at the word's end. */
  where?: 'after-vowel' | 'end' | 'after-vowel-end';
}

const VOWELS = 'aeiouyæøå';

const NORWEGIAN_CHANGES: readonly Change[] = [
  { from: 'aa', to: 'å' },
  // The soft consonants after a vowel: gade, kjøbe, bog, lade, tabe, mod.
  { from: 'b', to: 'p', where: 'after-vowel' },
  { from: 'd', to: 't', where: 'after-vowel' },
  { from: 'g', to: 'k', where: 'after-vowel' },
  // A short vowel's consonant written double: gik, op, Kat, Ven, Ting stays.
  ...['k', 't', 'p', 'm', 'n', 'l', 's'].map((c): Change => ({ from: c, to: c + c, where: 'after-vowel-end' })),
  { from: 'ld', to: 'll' },
  { from: 'nd', to: 'nn' },
  { from: 'ft', to: 'tt' },
  { from: 'vd', to: 'dd' },
  { from: 'øi', to: 'øy' },
  { from: 'ie', to: 'ye' },
  { from: 'e', to: 'ei' },
  { from: 'ig', to: 'eg', where: 'end' },
  { from: 'f', to: 'v', where: 'end' },
  { from: 'd', to: '', where: 'end' },
  { from: 'v', to: '', where: 'end' },
  { from: 'ede', to: 'et', where: 'end' },
  { from: 'ede', to: 'te', where: 'end' },
  { from: 'ph', to: 'f' },
  { from: 'th', to: 't' },
  { from: 'qv', to: 'kv' },
  { from: 'ch', to: 'k' },
  { from: 'tion', to: 'sjon' },
  { from: 'sion', to: 'sjon' },
  { from: 'c', to: 's' },
  { from: 'c', to: 'k' },
  { from: 'x', to: 'ks' },
  { from: 'z', to: 's' },
];

/**
 * Older spellings that are also a rare modern word of their own (mig, a rare verb's form; bog, a ship's bow; sten),
 * but in a book almost always the older spelling: read as the modern word first. And words the rules do not reach.
 */
const NORWEGIAN_FIRST: Readonly<Record<string, string>> = {
  mig: 'meg',
  dig: 'deg',
  sig: 'seg',
  af: 'av',
  ud: 'ut',
  op: 'opp',
  efter: 'etter',
  derefter: 'deretter',
  hvad: 'hva',
  kunde: 'kunne',
  lidt: 'litt',
  mand: 'mann',
  vand: 'vann',
  øie: 'øye',
  øine: 'øyne',
  fjeld: 'fjell',
  sten: 'stein',
  bog: 'bok',
  mod: 'mot',
  gik: 'gikk',
  fik: 'fikk',
  nat: 'natt',
  hendes: 'hennes',
  andet: 'annet',
  kjød: 'kjøtt',
  grøn: 'grønn',
  blev: 'ble',
  sagde: 'sa',
  havde: 'hadde',
  nu: 'nå',
  laa: 'lå',
  saa: 'så',
  fader: 'far',
  moder: 'mor',
  broder: 'bror',
  stod: 'sto',
  lod: 'lot',
  hvorledes: 'hvordan',
  thi: 'for',
  vilde: 'ville',
  skulde: 'skulle',
  ikkun: 'kun',
  // Written as one word then, as two now: read as today's two words, so the expressions they begin are found
  // ("satte sig istand til" is i stand til, able to; Hamsun's and Undset's books, 14 Dec).
  istand: 'i stand',
  iaar: 'i år',
  igaar: 'i går',
  idag: 'i dag',
  imorgen: 'i morgen',
  ifjor: 'i fjor',
  istykker: 'i stykker',
  tilsengs: 'til sengs',
  // "bære sig ad" is bære seg at, to behave.
  ad: 'at',
};

/**
 * Words only an older spelling has, common in any book written in it (saa, sig, nu, blev, efter, hvad, mig): how a
 * book shows it is in older spelling. "stod" and "kunde" are left out: modern books use them too.
 */
const NORWEGIAN_HALLMARKS = new Set(['saa', 'sig', 'nu', 'blev', 'skulde', 'vilde', 'gik', 'fik', 'efter', 'hvad', 'mig', 'dig', 'faa', 'gaa', 'naar', 'maatte', 'hendes', 'andet', 'ogsaa', 'op', 'af', 'ud', 'mand', 'havde', 'sagde']);

/**
 * Older words that are a common word of their own today: "kunde" is kunne "could" in an older book, but "customer" in
 * a modern one, and so are kunder and kundene. Read as the modern word only in a book in older spelling.
 */
const COMMON_TODAY = new Set(['kunde']);

const DANISH_CHANGES: readonly Change[] = [{ from: 'aa', to: 'å' }];
const DANISH_FIRST: Readonly<Record<string, string>> = { skulde: 'skulle', vilde: 'ville' };
/** Words with aa for å, common in any older Danish book. */
const DANISH_HALLMARKS = new Set(['paa', 'saa', 'naar', 'faa', 'gaa', 'staa', 'maatte', 'ogsaa', 'skulde', 'vilde', 'aar', 'haand', 'laa', 'saae', 'blaa']);

/** Each language's older spellings: its reforms' changes, the words read as their modern ones first, and its hallmarks. */
const OLDER: Readonly<Record<string, { changes: readonly Change[]; first: Readonly<Record<string, string>>; hallmarks: ReadonlySet<string> }>> = {
  nb: { changes: NORWEGIAN_CHANGES, first: NORWEGIAN_FIRST, hallmarks: NORWEGIAN_HALLMARKS },
  da: { changes: DANISH_CHANGES, first: DANISH_FIRST, hallmarks: DANISH_HALLMARKS },
};

/** The languages whose books may be in an older spelling. */
export const OLDER_SPELLING_LANGUAGES: ReadonlySet<string> = new Set(Object.keys(OLDER));

/** The older words a language reads as their modern ones first (Norwegian "mig": meg), or none. */
export function olderFirst(language: string): Readonly<Record<string, string>> {
  return OLDER[language]?.first ?? {};
}
/** Hallmarks per 1,000 words from which a book is in older spelling: about 50 in Hamsun's Markens grøde, under 1 in modern novels. */
const HALLMARKS_PER_1000 = 5;

/** Whether a book's words (lower case) are in an older spelling: enough of them are words only it has. */
export function inOlderSpelling(words: readonly string[], language = 'nb'): boolean {
  const hallmarks = OLDER[language]?.hallmarks;
  if (words.length === 0 || !hallmarks) return false;
  const found = words.filter((word) => hallmarks.has(word)).length;
  return (1000 * found) / words.length >= HALLMARKS_PER_1000;
}

const MAX_CHANGES = 3;
const MAX_LENGTH = 24;

/**
 * The modern spelling of an older one, by the reforms' changes: the first spelling `known` accepts, with the fewest
 * changes; null when none is known (or the word is known as it is). `rules` false: only the words read as their modern ones first,
 * for a book in today's spelling (see inOlderSpelling), where the changes read English words and names as Norwegian
 * ("the" as te, "Rakel" as rakkel) far more often than they find an older spelling.
 */
export function modernSpelling(word: string, known: (spelling: string) => boolean, rules = true, language = 'nb'): string | null {
  const older = OLDER[language];
  if (!older) return null;
  const first = older.first[word];
  if (first && known(first) && (rules || !COMMON_TODAY.has(word))) return first;
  if (!rules || word.length > MAX_LENGTH || known(word)) return null;
  let level = [word];
  const seen = new Set(level);
  for (let n = 0; n < MAX_CHANGES; n++) {
    const next: string[] = [];
    for (const spelling of level) {
      for (const changed of changesOf(spelling, older.changes)) {
        if (seen.has(changed)) continue;
        seen.add(changed);
        if (known(changed)) return changed;
        next.push(changed);
      }
    }
    level = next;
  }
  return null;
}

/** Every spelling one change away. */
function changesOf(word: string, changes: readonly Change[]): string[] {
  const out: string[] = [];
  for (const change of changes) {
    let at = word.indexOf(change.from);
    while (at >= 0) {
      const end = at + change.from.length;
      if (fits(change, word, at, end)) out.push(word.slice(0, at) + change.to + word.slice(end));
      at = word.indexOf(change.from, at + 1);
    }
  }
  return out;
}

function fits(change: Change, word: string, at: number, end: number): boolean {
  const afterVowel = at > 0 && VOWELS.includes(word[at - 1]!);
  const atEnd = end === word.length;
  switch (change.where) {
    case 'after-vowel':
      return afterVowel;
    case 'end':
      return atEnd && at > 0;
    case 'after-vowel-end':
      // Doubled at the end, or before an ending (gikk, katten): never a vowel's own end.
      return afterVowel && (atEnd || !VOWELS.includes(word[end] ?? '') || word.slice(end).length <= 3);
    default:
      return true;
  }
}
