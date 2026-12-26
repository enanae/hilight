/** The spelling of Norwegian books from before the reforms of 1907, 1917 and 1938; how it is used is in forms/older-spellings.ts. */
import type { OlderSpellings, SpellingChange } from './shape';

const CHANGES: readonly SpellingChange[] = [
  { from: 'aa', to: 'å' },
  // The soft consonants after a vowel: gade, kjøbe, bog, lade, tabe, mod.
  { from: 'b', to: 'p', where: 'after-vowel' },
  { from: 'd', to: 't', where: 'after-vowel' },
  { from: 'g', to: 'k', where: 'after-vowel' },
  // A short vowel's consonant written double: gik, op, Kat, Ven, Ting stays.
  ...['k', 't', 'p', 'm', 'n', 'l', 's'].map((c): SpellingChange => ({ from: c, to: c + c, where: 'after-vowel-end' })),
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
const FIRST: Readonly<Record<string, string>> = {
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
const HALLMARKS = new Set(['saa', 'sig', 'nu', 'blev', 'skulde', 'vilde', 'gik', 'fik', 'efter', 'hvad', 'mig', 'dig', 'faa', 'gaa', 'naar', 'maatte', 'hendes', 'andet', 'ogsaa', 'op', 'af', 'ud', 'mand', 'havde', 'sagde']);

/**
 * Older words that are a common word of their own today: "kunde" is kunne "could" in an older book, but "customer" in
 * a modern one, and so are kunder and kundene. Read as the modern word only in a book in older spelling.
 */
const COMMON_TODAY = new Set(['kunde']);

export const NORWEGIAN_OLDER_SPELLINGS: OlderSpellings = { changes: CHANGES, first: FIRST, hallmarks: HALLMARKS, commonToday: COMMON_TODAY };
