/**
 * Older Norwegian spellings (12 Dec): books printed before the spelling reforms of 1907, 1917 and 1938, and Riksmål
 * books after them, spell many words the Danish way: gaa (gå), efter (etter), Gaden (gaten), kjøbte (kjøpte), mig
 * (meg), Mand (mann), gik (gikk), høi (høy). A word the form table does not know is tried in the modern spelling the
 * reforms gave it, change by change, and the first spelling the table knows is the word's.
 *
 * The changes are the reforms' own rules, each tried at each place it fits, up to three in one word; the fewest
 * changes win. Nothing is changed in a word the table knows (kald stays kald, not kall), and a change is only kept
 * when it ends in a word the table knows, so a name or a foreign word stays as it is.
 */

/** A change: what an older spelling has, what the modern one has, and where it may be (null: anywhere). */
interface Change {
  from: string;
  to: string;
  /** The letter before must be a vowel (soft consonants: gade, kjøbe, bog), or the change is at the word's end. */
  where?: 'after-vowel' | 'end' | 'after-vowel-end';
}

const VOWELS = 'aeiouyæøå';

const CHANGES: readonly Change[] = [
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
export const OLDER_FIRST: Readonly<Record<string, string>> = {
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
};

const MAX_CHANGES = 3;
const MAX_LENGTH = 24;

/**
 * The modern spelling of an older one, by the reforms' changes: the first spelling `known` accepts, with the fewest
 * changes; null when none is known (or the word is known as it is).
 */
export function modernSpelling(word: string, known: (spelling: string) => boolean): string | null {
  const first = OLDER_FIRST[word];
  if (first && known(first)) return first;
  if (word.length > MAX_LENGTH || known(word)) return null;
  let level = [word];
  const seen = new Set(level);
  for (let n = 0; n < MAX_CHANGES; n++) {
    const next: string[] = [];
    for (const spelling of level) {
      for (const changed of changesOf(spelling)) {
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
function changesOf(word: string): string[] {
  const out: string[] = [];
  for (const change of CHANGES) {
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
