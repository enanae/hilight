/**
 * Other forms of a word to look up when the dictionary has no entry for the
 * form found in the text: per language, most likely first.
 */
import { koreanForms } from './korean-particles';

const MIN_ARABIC_LETTERS = 2;

/** Arabic vowel marks (fathatan to sukun, superscript alef) and tatweel. */
const ARABIC_MARKS = /[ً-ْٰـ]/g;
/** The conjunctions و and ف written onto the word. */
const ARABIC_CONJUNCTION = /^[وف]/;
/** The article ال, alone or after one of the particles و ب ف ك; ل followed by ال is written لل. */
const ARABIC_ARTICLE = /^(?:[وبفك]?ال|لل)/;

const ARABIC_RULES: ((word: string) => string)[] = [
  (w) => w.replace(ARABIC_MARKS, ''),
  (w) => w.replace(ARABIC_CONJUNCTION, ''),
  (w) => w.replace(ARABIC_ARTICLE, ''),
];

/** Each Arabic rule applied to the form the rule before it produced, never leaving fewer than 2 letters. */
function arabicForms(word: string): string[] {
  const forms: string[] = [];
  let current = word;
  for (const rule of ARABIC_RULES) {
    const next = rule(current);
    if (next === current || [...next].length < MIN_ARABIC_LETTERS) continue;
    current = next;
    forms.push(next);
  }
  return forms;
}

/** The word with its first letter in upper case: German nouns are written so, and Wiktionary's page names are case-sensitive. */
function capitalised(word: string): string[] {
  const [first = '', ...rest] = [...word];
  return [first.toLocaleUpperCase('de') + rest.join('')];
}

/** The fewest letters a German stem keeps once an ending is taken off. */
const MIN_GERMAN_STEM = 3;

/**
 * German endings a noun takes in the genitive (-es, -s) and the plural or dative (-en, -n, -e), each with the
 * endings to take off, likeliest first: Hases is Hase + s, Flußpferdes is Flußpferd + es (Flußpferde, its plural, is tried first and leads there too), Löwen is Löwe + n.
 */
const GERMAN_ENDINGS: [ending: string, ...cuts: string[]][] = [
  ['es', 's', 'es'],
  ['en', 'n', 'en'],
  ['s', 's'],
  ['n', 'n'],
  ['e', 'e'],
];

/**
 * A German word's other forms: capitalised (German nouns are written so, and Wiktionary's page names are
 * case-sensitive), then the noun with its case or plural ending taken off (first-page check of 8 Dec: Hases and
 * Flußpferde had no definition while Hase and Flußpferd had one). Wiktionary has pages for most plurals, so the
 * stems matter mostly for genitives and old spellings.
 */
function germanForms(word: string): string[] {
  const [capital = word] = capitalised(word);
  const rule = GERMAN_ENDINGS.find(([ending]) => capital.endsWith(ending));
  const stems = (rule?.slice(1) ?? []).map((cut) => capital.slice(0, -cut.length)).filter((stem) => [...stem].length >= MIN_GERMAN_STEM);
  return [capital, ...stems];
}

const MIN_NORDIC_LETTERS = 3;

/**
 * An ending and what to put after the rest of the word, most likely first: ''
 * for nothing, '~' for an e before the last letter (Swedish fönstret →
 * fönster). The order matters only when both forms are words, since the first
 * one found wins: snakker could be snakk "talk" or snakke "to talk".
 *
 * Endings that are mostly verb endings try the verb's infinitive first (stem +
 * e, Swedish stem + a). Many Scandinavian verbs have a noun that is their bare
 * stem (snakk, kast, svar, rop, smil; Swedish tal, mål, svar, skratt), while a
 * plural or definite noun whose stem + e is another word is rarer (Norwegian
 * huset and huse "to house", ganger and gange). Endings that are mostly noun
 * endings keep the bare stem first. Chosen from how the words are formed, not
 * from counts.
 */
type NordicRule = [ending: string, ...adds: string[]];

/**
 * Norwegian Bokmål. Longer endings first. -ene/-ane definite plural, -en/-et/-a
 * definite singular, -er/-e plural, -te/-de/-t/-et verb forms and neuter
 * adjectives. Nouns in -e and verbs in -e lose it, so the stem + e is tried too
 * (jentene → jente, snakket → snakke). -er (present tense and plural), -et
 * (past tense and neuter definite) and -a (past tense and feminine definite)
 * try stem + e first: told in the past tense, a Norwegian book has its -et
 * verbs on every page.
 */
const NB_RULES: NordicRule[] = [
  ['ene', '', 'e'],
  ['ane', '', 'e', 'a'],
  ['en', '', 'e'],
  ['et', 'e', ''],
  ['er', 'e', ''],
  ['te', 'e', ''],
  ['de', 'e', ''],
  ['a', 'e', ''],
  ['t', ''],
  ['e', ''],
];

/**
 * Danish. -erne/-ene/-en/-et definite, -er/-e/-r plural, -ede/-te/-de past; a
 * doubled consonant before the ending is single in the base (katten → kat).
 * -er is also the present tense of every verb, so it tries stem + e first
 * (taler → tale, piger → pige); -et keeps the bare stem first, since the
 * Danish past tense is -ede and -et is mostly the neuter definite (vandet → vand).
 */
const DA_RULES: NordicRule[] = [
  ['erne', '', 'e'],
  ['ene', '', 'e'],
  ['en', '', 'e'],
  ['et', '', 'e'],
  ['er', 'e', ''],
  ['ede', 'e', ''],
  ['te', 'e', ''],
  ['de', 'e', ''],
  ['t', ''],
  ['e', ''],
  ['r', ''],
];

/**
 * Swedish. -arna/-erna/-orna/-na definite plural, -an/-en/-et/-n/-t definite
 * singular, -ar/-er/-or plural and present, -ade/-de/-te past. Base forms end
 * in -a (flickorna → flicka, talade → tala) or -e. -ar and -er try stem + a
 * first, for the present tense (talar → tala, not tal "number"; säger → säga).
 */
const SV_RULES: NordicRule[] = [
  ['arna', '', 'e', 'a'],
  ['erna', '', 'e'],
  ['orna', 'a', ''],
  ['an', 'a'],
  ['en', '', 'e'],
  ['et', '', 'e', '~'],
  ['ar', 'a', '', 'e'],
  ['or', 'a', ''],
  ['er', 'a', '', 'e'],
  ['ade', 'a', ''],
  ['de', 'a', ''],
  ['te', 'a', ''],
  ['na', ''],
  ['n', ''],
  ['t', ''],
  ['a', ''],
];

/**
 * Whether a doubled final consonant of the stem is made single, and where the
 * single form goes. 'm' is Norwegian: a word never ends in mm, so stem mm (rem
 * + me, from remmene) has the base rem, and rem comes first. The other doubled
 * consonants stay: the Norwegian base keeps them (venn, katt, buss, topp).
 */
type NordicLanguage = { rules: NordicRule[]; undouble?: 'before' | 'after' | 'm' };

const NORDIC: Record<string, NordicLanguage> = {
  nb: { rules: NB_RULES, undouble: 'm' },
  da: { rules: DA_RULES, undouble: 'before' },
  sv: { rules: SV_RULES, undouble: 'after' },
};

const VOWELS = 'aeiouyåæøäö';

/** The stem with a final doubled consonant made single, or null when it does not end in one. */
function undoubled(stem: string): string | null {
  const [a, b] = [stem.at(-1), stem.at(-2)];
  return a !== undefined && a === b && !VOWELS.includes(a) ? stem.slice(0, -1) : null;
}

/** The stem followed by one added ending, each placed as the language's undoubling setting says. */
function withAdd(stem: string, add: string, undouble: NordicLanguage['undouble']): string[] {
  if (add === '~') return [`${stem.slice(0, -1)}e${stem.slice(-1)}`];
  if (add !== '') return [stem + add];
  const single = undoubled(stem);
  if (single === null || !undouble) return [stem];
  if (undouble === 'm') return stem.endsWith('mm') ? [single, stem] : [stem];
  return undouble === 'before' ? [single, stem] : [stem, single];
}

/** Base forms for the word read as an inflected form, one rule after another so the commonest reading comes first. */
function nordicBases(language: NordicLanguage, word: string): string[] {
  const forms: string[] = [];
  for (const [ending, ...adds] of language.rules) {
    if (!word.endsWith(ending)) continue;
    const stem = word.slice(0, -ending.length);
    if (stem.length < MIN_NORDIC_LETTERS) continue;
    for (const add of adds) forms.push(...withAdd(stem, add, language.undouble));
  }
  return forms.filter((form) => form.length >= MIN_NORDIC_LETTERS);
}

/**
 * Forms of a Norwegian, Danish or Swedish word without its definite or plural
 * ending. A genitive -s is read off first when what remains still has such an
 * ending: mannens → mannen → mann; the base of the remainder comes first, the
 * remainder itself second.
 */
function nordicForms(language: string, word: string): string[] {
  const config = NORDIC[language];
  if (!config) return [];
  const lower = word.toLocaleLowerCase();
  if (lower.endsWith('s')) {
    const rest = lower.slice(0, -1);
    const bases = hasEnding(config, rest) ? nordicBases(config, rest) : [];
    if (bases.length > 0) return [bases[0] as string, rest, ...bases.slice(1)];
  }
  return nordicBases(config, lower);
}

/** Whether the word ends in one of the language's endings of two letters or more. */
function hasEnding(language: NordicLanguage, word: string): boolean {
  return language.rules.some(([ending]) => ending.length >= 2 && word.endsWith(ending));
}

/** The language's endings of 3 letters or more (ene, erne, arna), which are never a word's second part. Empty for other languages. */
export function longEndings(language: string): string[] {
  return (NORDIC[language]?.rules ?? []).map(([ending]) => ending).filter((ending) => ending.length >= 3);
}

/**
 * Portuguese infinitives lose their final r before a pronoun joined with a hyphen, and take an accent: pegá-los,
 * mantê-la, perseguí-lo, compô-lo. The page splits the word at the hyphen, and the dictionary seldom has "pegá" or
 * "mantê", so the infinitive is tried: the accented vowel unaccented, then r.
 */
const PORTUGUESE_CLIPPED: Record<string, string> = { á: 'ar', ê: 'er', í: 'ir', ô: 'or' };

function portugueseForms(word: string): string[] {
  const last = word.slice(-1);
  const stem = word.slice(0, -1);
  const ending = PORTUGUESE_CLIPPED[last];
  return ending && stem.length > 0 ? [stem + ending] : [];
}

const FORMS: Record<string, (word: string) => string[]> = {
  ar: arabicForms,
  da: (word) => nordicForms('da', word),
  de: germanForms,
  ko: koreanForms,
  nb: (word) => nordicForms('nb', word),
  pt: portugueseForms,
  sv: (word) => nordicForms('sv', word),
};

/** The forms to try after `word` itself, without repeats and without the word itself. Empty for a language without rules. */
export function fallbackForms(language: string, word: string): string[] {
  const forms = FORMS[language]?.(word) ?? [];
  return [...new Set(forms)].filter((form) => form !== word);
}
