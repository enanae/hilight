/**
 * Ways to read a word as two dictionary words, for the languages that write
 * compounds as one word: Norwegian, Danish, Swedish, German and Dutch. Wiktionary
 * lacks most compounds (krigsakademiet, Modalkategorie) but has their parts.
 */
import { fallbackForms, longEndings } from './fallback-forms';
import { nameCaseForms } from './name-cases';
import { withoutParticle } from './korean-particles';
import { grammarLists, type GrammarList } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';
import { capitalisesNouns } from '../languages/writing';

const MIN_PART = 3;
/**
 * German noun, adjective and verb endings, for the check at a doubled
 * consonant (Bet|ten is Bett + en). fallback-forms.ts has no German endings;
 * the Nordic ones come from its rules (see compoundSplits).
 */
const GERMAN_ENDINGS = ['e', 'en', 'em', 'er', 'es', 'n', 's', 'ern', 'ens'];
/** Dutch endings, for the same check: kat|ten is kat + ten, the plural of kat, not kat + ten. */
const DUTCH_ENDINGS = ['e', 'en', 'er', 'ere', 'st', 'ste', 's'];
/** The endings that may follow a doubled consonant, for languages whose base forms fallback-forms.ts does not give. */
const ENDINGS_AFTER_DOUBLE: Record<string, string[]> = { de: GERMAN_ENDINGS, nl: DUTCH_ENDINGS };
const VOWELS = 'aeiouyåæøäöü';
/** How many of the word's base forms give a head (see compoundSplits). */
const MAX_BASES = 2;

/** The last vowel a first part may drop before the second: Swedish grädd|tårta (grädde), kyrk|klocka (kyrka). */
const DROPPED_VOWELS: Record<string, string[]> = { sv: ['e', 'a'] };

/** The letters that may join the two parts: krig-s-akademi, orm-e-sjel, Frau-en-kirche. */
const LINKERS: Record<string, string[]> = {
  nb: ['s', 'e'],
  da: ['s', 'e'],
  sv: ['s', 'e'],
  de: ['es', 's', 'en', 'n', 'e'],
  // enkelspel + toernooi, stad-s-park, boek-en-kast, zonn-e-bloem (sprint 2, 15 Dec 2026: Dutch compounds had no definition).
  nl: ['s', 'en', 'e'],
  // syksy|päivä, kirja-n-kansi: a Finnish first part is the nominative or the genitive in -n (16 Dec 2026).
  fi: ['n'],
};

/**
 * The genitive endings a name takes in the languages that split compounds: Russlands, Norges, Englands (nb, da, sv),
 * Deutschlands, Rheines (de), Nederlands' or Anna's (nl), Suomen (fi). English-style 's is taken off everywhere.
 */
const NAME_GENITIVES: Record<string, string[]> = {
  nb: ['s'],
  nn: ['s'],
  da: ['s'],
  sv: ['s'],
  de: ['es', 's'],
  nl: ['s'],
  fi: ['n'],
};

/**
 * Forms to ask for a word printed with a capital as a name, before it is split into parts: the name as printed, then
 * without a genitive ending (Russlands: Russlands, Russland) or in its dictionary form (Барселоні: Барселона).
 * Russlands was read as rus "intoxication" + land (Ane, 17 Dec 2026).
 */
export function nameForms(language: string, name: string): string[] {
  const forms = [name];
  const apostrophe = name.match(/^(.+?)['’]s?$/u) ?? name.match(/^(.+?)['’]s$/u);
  if (apostrophe?.[1]) forms.push(apostrophe[1]);
  for (const ending of NAME_GENITIVES[primaryLanguage(language)] ?? []) {
    if (name.length - ending.length >= 3 && name.endsWith(ending)) forms.push(name.slice(0, -ending.length));
  }
  return [...new Set([...forms, ...nameCaseForms(language, name)])];
}

/**
 * Prefixes the dictionary has entries for, per language: a first part spelled like one is asked for as the prefix
 * first (unn-vike "avoid", not unne "grant" + vik "bay"; u-gjerne "reluctantly"). Only prefixes that are no common
 * word of their own (not "for", "til", "over").
 */
const PREFIXES: Record<string, ReadonlySet<string>> = {
  // Not ur (a clock in nb, da and sv: urmaker), bi (a bee in da and sv: bikupa) or Danish gen (a gene: gensplejset),
  // common words of their own that start compounds as often as the prefix does (check of each language, 18 Dec 2026).
  nb: new Set(['u', 'unn', 'mis', 'van', 'be', 'gjen', 'sam', 'bi']),
  nn: new Set(['u', 'unn', 'mis', 'van', 'be', 'gjen', 'sam', 'bi']),
  da: new Set(['u', 'und', 'mis', 'van', 'be', 'sam']),
  sv: new Set(['o', 'und', 'miss', 'van', 'be', 'åter', 'sam']),
  // Haupt alone is an old word for "head": Haupteingang is the "main entrance" (24 Dec 2026).
  de: new Set(['un', 'miss', 'be', 'ver', 'zer', 'ent', 'er', 'ur', 'ge', 'haupt']),
  nl: new Set(['on', 'mis', 'be', 'ver', 'ont', 'her', 'ge']),
};

/** Whether a first part is one of the language's prefixes. */
export function isPrefix(language: string, part: string): boolean {
  return PREFIXES[primaryLanguage(language)]?.has(part.toLocaleLowerCase()) === true;
}

/**
 * Endings that make a word of another word, per language, which are spelled like a word of their own: a second part
 * spelled like one is asked for as the ending first (Danish pludselig-hed "suddenness", not hed "hot"; Dutch
 * -loos "without", not loos "false"). Only where the word hardly ever ends a compound: not Danish skab "cupboard".
 */
const SUFFIXES: Record<string, ReadonlySet<string>> = {
  nb: new Set(['het', 'løs']),
  nn: new Set(['het', 'laus']),
  da: new Set(['hed', 'løs']),
  sv: new Set(['het', 'lös', 'skap']),
  de: new Set(['heit', 'keit', 'los', 'schaft']),
  nl: new Set(['heid', 'loos', 'schap']),
};

/** Whether a second part is one of the language's endings. */
export function isSuffix(language: string, part: string): boolean {
  return SUFFIXES[primaryLanguage(language)]?.has(part.toLocaleLowerCase()) === true;
}

/**
 * The ending that makes a noun of a verb in Norwegian, Danish and Swedish, with the noun's own endings. Its letters
 * are no second part: Danish vedtagelse "passing (of a law)" was read as vedta + el "electricity" (25 Dec 2026).
 */
const VERBAL_NOUN = /^else(?:n|r|rne|rna|ne)?s?$/u;
const HAS_VERBAL_NOUN: ReadonlySet<string> = new Set(['nb', 'nn', 'da', 'sv']);

/** Whether the letters from the split on are only that ending. */
const isVerbalNounEnding = (language: string, rest: string): boolean => HAS_VERBAL_NOUN.has(primaryLanguage(language)) && VERBAL_NOUN.test(rest);

/**
 * Words that start no compound: conjunctions (Danish mod|eller is no "against" + "or"). Pronouns may: many are nouns
 * too, and start real compounds (Swedish vår|möte "spring meeting", Dutch zij|straat "side street", German ein|klagen).
 */
const NO_FIRST: readonly GrammarList[] = ['conjunctions'];
/** Words that end no compound: conjunctions, pronouns and articles (Danish hun|ter, Swedish nor|den, German Lea|der). */
const NO_HEAD: readonly GrammarList[] = ['conjunctions', 'pronouns', 'personal', 'subject', 'articles', 'articles-or-pronouns'];

/**
 * Whether two words may be a compound's parts: the first is no conjunction, the head no conjunction, pronoun or
 * article, by the language's grammar lists (18 Dec 2026). A word the dictionary lacks was read as such parts (Danish modeller as mod
 * "against" + eller "or", Swedish norden as nor + den "the"); a real compound joins words that name things, actions
 * or qualities. Prefixes and prepositions stay allowed: German ein|bauen, Danish der|til, for|fra.
 */
export function mayBeParts(language: string, first: string, head: string): boolean {
  const lists = grammarLists(language);
  const is = (names: readonly GrammarList[], word: string) => names.some((name) => lists.has(name, word.toLocaleLowerCase()));
  return !is(NO_FIRST, first) && !is(NO_HEAD, head);
}

export interface CompoundSplit {
  /** The first part, as the dictionary writes it. */
  first: string;
  /** Forms of the second part to try, likeliest first. */
  heads: string[];
}

/** The part as the dictionary writes it: with a capital where every noun has one (German), else in lower case. */
function asWritten(language: string, part: string): string {
  return capitalisesNouns(language) ? part.charAt(0).toLocaleUpperCase(language) + part.slice(1) : part;
}

/**
 * The ways to read `word` as a first part and a second part, both at least 3
 * letters, likeliest first. Splits at a linking letter come first (krig + s +
 * akademi), the one with the longer second part before the other, since the
 * second part is the compound's head and says more; then the splits without
 * one, again longer second part first. At a linking s the first part is tried
 * without it, then with it (pris + liste); at a linking e with it, then
 * without (jente + navn, then orm + sjel), since words in -e are common. The
 * second part carries the inflection, so its forms come from the word's base
 * forms (fallback-forms.ts: krigsakademiet → krigsakademi → akademi), then as
 * printed. A second part that is just an ending (ene) is dropped. So is a
 * split between two identical consonants when the rest after the second
 * consonant is an ending: remmene is remm + ene, not rem + mene, and katten is
 * katt + en. A real joint at a doubled consonant has more than an ending after
 * it (fahr|rad, sommer|regn) and stays. For Norwegian, Danish and Swedish
 * "is an ending" means the word's base forms (all of fallback-forms.ts's
 * endings, short ones included) contain the first part with or without the
 * doubled letter; for German it means the rest is in GERMAN_ENDINGS. Empty for
 * other languages.
 */
export function compoundSplits(language: string, word: string): CompoundSplit[] {
  if (language === 'ko') return koreanSplits(word);
  const linkers = LINKERS[language];
  if (!linkers) return [];
  const lower = word.toLocaleLowerCase();
  const allBases = language === 'de' ? [] : fallbackForms(language, word);
  const bases = allBases.slice(0, MAX_BASES);
  const endings = longEndings(language);
  const headsAt = (at: number): string[] => {
    if (isVerbalNounEnding(language, lower.slice(at))) return [];
    const heads = [...bases.filter((base) => base.startsWith(lower.slice(0, at))).map((base) => base.slice(at)), lower.slice(at)];
    // A second part that is only an inflectional ending (buss + ene) is the word's own ending, not a head.
    return [...new Set(heads)].filter((head) => head.length >= MIN_PART && !endings.includes(head)).map((head) => asWritten(language, head));
  };
  /** Whether the letters on both sides of the split are one doubled consonant (rem|mene), which the base form's single letter explains. */
  const insideDouble = (at: number): boolean => lower[at - 1] === lower[at] && !VOWELS.includes(lower[at] ?? '');
  /** Whether the word is its first `at` letters, one more of the doubled consonant, and an inflectional ending (kat|t|en). */
  const doubledBeforeEnding = (at: number): boolean =>
    insideDouble(at) &&
    (ENDINGS_AFTER_DOUBLE[language]
      ? ENDINGS_AFTER_DOUBLE[language].includes(lower.slice(at + 1))
      : allBases.includes(lower.slice(0, at)) || allBases.includes(lower.slice(0, at + 1)));

  const linked: { first: string; at: number; linker: string }[] = [];
  for (let end = MIN_PART; end <= lower.length - MIN_PART; end++) {
    for (const linker of linkers) {
      // An ending keeps its own letters: martelaar|schap "-ship", not martelaar + s + chap.
      if (lower.startsWith(linker, end) && end + linker.length <= lower.length - MIN_PART && !isSuffix(language, lower.slice(end))) {
        linked.push({ first: lower.slice(0, end), at: end + linker.length, linker });
      }
    }
  }
  linked.sort((a, b) => a.at - b.at);

  const splits: CompoundSplit[] = [];
  const seen = new Set<string>();
  const add = (first: string, at: number) => {
    const key = `${first}|${at}`;
    // Only when the first part is the word's own letters: krig + s + skip is a linker, not a doubling.
    const heads = (first.length === at && doubledBeforeEnding(at) ? [] : headsAt(at)).filter((head) => mayBeParts(language, first, head));
    if (first.length < MIN_PART || heads.length === 0 || seen.has(key)) return;
    seen.add(key);
    splits.push({ first: asWritten(language, first), heads });
  };
  for (const { first, at, linker } of linked) {
    const withLinker = lower.slice(0, at);
    if (linker === 'e') add(withLinker, at);
    add(first, at);
    add(withLinker, at);
  }
  for (let at = MIN_PART; at <= lower.length - MIN_PART; at++) add(lower.slice(0, at), at);
  // A Swedish first part drops its last vowel: grädd|tårta is grädde + tårta, kyrk|klocka kyrka + klocka (18 Dec 2026:
  // gräddtårtan had no definition on a page of Harry Potter in Swedish). Tried after every split as printed.
  for (const vowel of DROPPED_VOWELS[language] ?? []) {
    for (let at = MIN_PART; at <= lower.length - MIN_PART; at++) {
      if (!VOWELS.includes(lower[at - 1] ?? '')) add(lower.slice(0, at) + vowel, at);
    }
  }
  return splits;
}

/** Syllables in the usual Korean noun: most are two (연못, 나무, 학교), so splits into two-syllable parts come first. */
const KOREAN_NOUN = 2;
/** A two-syllable word is not split: its syllables alone are seldom its meaning (풍덩 is a splash, not 풍 + 덩). */
const MIN_KOREAN_COMPOUND = 3;

/**
 * The ways to read a Korean noun as two nouns written together (연못물: 연못 + 물, 나무꾼: 나무 + 꾼), on the word
 * without its particle when it has one. Splits with both parts at least two syllables come first, then a one-syllable
 * second part (물, 가, 꾼), then a one-syllable first part; within each, the longer second part first, as for the
 * other languages. A word with a particle is split without it. The second part is tried as written: Korean nouns do not inflect.
 */
function koreanSplits(word: string): CompoundSplit[] {
  const withoutIt = withoutParticle(word);
  const stems = withoutIt.length > 0 ? withoutIt : [word];
  const ranked: { split: CompoundSplit; stem: number; rank: number; head: number }[] = [];
  for (const [index, stem] of stems.entries()) {
    const syllables = [...stem];
    if (syllables.length < MIN_KOREAN_COMPOUND) continue;
    for (let at = 1; at < syllables.length; at++) {
      const first = syllables.slice(0, at).join('');
      const head = syllables.slice(at).join('');
      const short = (at < KOREAN_NOUN ? 2 : 0) + (syllables.length - at < KOREAN_NOUN ? 1 : 0);
      ranked.push({ split: { first, heads: [head] }, stem: index, rank: short, head: syllables.length - at });
    }
  }
  ranked.sort((a, b) => a.stem - b.stem || a.rank - b.rank || b.head - a.head);
  const seen = new Set<string>();
  return ranked
    .map(({ split }) => split)
    .filter(({ first, heads }) => {
      const key = `${first}|${heads[0]}`;
      return !seen.has(key) && seen.add(key) !== undefined;
    });
}

/**
 * First parts that always take a linking s before a head (Norwegian, Danish and Swedish): forsamling-s-hus,
 * kjærlighet-s-sang, stasjon-s-by, ungdom-s-tid, regjering-s-skifte, vennskap-s-bånd.
 */
const S_TAKING_ENDINGS: Readonly<Record<string, readonly string[]>> = {
  nb: ['ing', 'het', 'sjon', 'dom', 'else', 'skap', 'tet', 'nad'],
  da: ['ing', 'hed', 'tion', 'dom', 'else', 'skab', 'tet'],
  sv: ['ing', 'het', 'tion', 'dom', 'else', 'skap', 'tet', 'nad'],
};

/**
 * Where a split reads an s as a linking letter (banan + s + elger, hår + s + trå), the same split with the s kept on
 * the head, when the table knows that head too: banan + selger, hår + strå. Heads that start with s (st, sk, sl, sp,
 * sv) are far more common than a linking s whose head also reads as a word without it, so the kept s wins; a first
 * part that always takes a linking s (forsamling-s-hus) keeps its linker. Null when the split has no linking s or
 * the table lacks the head with it.
 */
function headKeepingS(
  language: string,
  word: string,
  first: string,
  head: string,
  formOfPart: (part: string) => string | null,
): string | null {
  const endings = S_TAKING_ENDINGS[language];
  const firstLower = first.toLocaleLowerCase();
  if (!endings || endings.some((ending) => firstLower.endsWith(ending))) return null;
  const rest = word.toLocaleLowerCase().slice(firstLower.length);
  if (!rest.startsWith('s') || !rest.slice(1).startsWith(head.slice(0, 2))) return null;
  return formOfPart(`s${head}`) ?? formOfPart(rest);
}

/**
 * Languages whose compounds are read only through the table of forms (tableSplit), never by looking up the splits of
 * compoundSplits one by one: a Finnish word inflects so much that some split of an ordinary form is nearly always two
 * dictionary words (punotti as pun + otti), so only parts the table knows are trusted.
 */
export const TABLE_SPLITS_ONLY: ReadonlySet<string> = new Set(['fi']);
/** The shortest head a Finnish table split may have, as printed and as its dictionary form: vallan|neet is not valta + ee. */
const MIN_FINNISH_HEAD = { printed: 3, form: 3 };

/**
 * Whether a Finnish split's parts look like a real compound. The first part is printed as its dictionary form
 * (syksy|päivä) or as its genitive in -n (kaupungin|talo), never as an inflected verb (tuli|puna is not tulla + puna).
 * The head is long enough and starts like its dictionary form, so a split never ends in a bare ending (ottaja|tani).
 */
function finnishParts(first: string, firstForm: string, head: string, headForm: string): boolean {
  const firstIsBase = first.toLocaleLowerCase() === firstForm.toLocaleLowerCase() || first.toLocaleLowerCase().endsWith('n');
  return (
    firstIsBase &&
    head.length >= MIN_FINNISH_HEAD.printed &&
    headForm.length >= MIN_FINNISH_HEAD.form &&
    headForm.slice(0, 2).toLocaleLowerCase() === head.slice(0, 2).toLocaleLowerCase()
  );
}

/**
 * The head's dictionary form, or the head as printed where that form is shorter than a part may be: Norwegian data|sett
 * is data + sett "a set", not + se "to see", and Danish stråler is never strå + le "to laugh" (18 Dec 2026). Null
 * where neither will do.
 */
function headOf(head: string, form: string | null): string | null {
  if (!form) return null;
  if (form.length >= MIN_PART) return form;
  return head.length >= MIN_PART ? head : null;
}

/**
 * The likeliest split whose two parts a table of forms knows, as the
 * dictionary forms to look up ("militærledelsen": militær + ledelse, the
 * second part an inflected form), or null. `formOfPart` gives a part's
 * dictionary form from the table, null when the table lacks it. Tried before
 * the splits of compoundSplits are looked up one by one. A linking s gives way
 * to a head that starts with s (headKeepingS: bananselgeren is banan + selger). `formOfHead` gives the head's
 * dictionary form, where a noun may come first (tableHeadForm); by default the same as `formOfPart`.
 */
export function tableSplit(
  language: string,
  word: string,
  formOfPart: (part: string) => string | null,
  formOfHead: (part: string) => string | null = formOfPart,
): { first: string; head: string } | null {
  for (const { first, heads } of compoundSplits(language, word)) {
    const firstForm = formOfPart(first);
    if (!firstForm) continue;
    // The table knows the head as printed (lyset: lys), so that comes before the guessed base forms (lyse).
    const printed = heads.at(-1);
    for (const head of printed === undefined ? heads : [printed, ...heads.slice(0, -1)]) {
      const found = formOfHead(head);
      if (found && language === 'fi' && !finnishParts(first, firstForm, head, found)) continue;
      const headForm = headOf(head, found);
      if (headForm && !mayBeParts(language, firstForm, headForm)) continue;
      if (headForm) return { first: firstForm, head: headKeepingS(language, word, first, head, formOfHead) ?? headForm };
    }
  }
  return null;
}
