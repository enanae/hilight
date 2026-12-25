/**
 * What a dictionary prints next to a noun, read from the headword line of the language's section of its Wiktionary
 * page (word panel round, story WP4): its gender, which gives the article the low word panel sets before it ("la
 * casa", "die Ausnahme"), its plural (German: "· plural Ausnahmen"), a Korean word's hanja ("후회(後悔)"), a Polish verb's
 * aspect partner ("· perfective zrobić") and an Arabic word's root ("· ك ت ب").
 */
import { sectionRoot } from './wiktionary-page';
import { primaryLanguage } from '../text/word-key';

export type Gender = 'm' | 'f' | 'n' | 'c';

export interface HeadFacts {
  /** The heading the headword line stands under: "Noun", "Verb". */
  partOfSpeech: string;
  genders: Gender[];
  /** The headword is itself a plural ("f pl": manzanas, a page of its own). Missing in facts kept before it was read. */
  pluralNoun?: boolean;
  plural: string | null;
  hanja: string | null;
  /** A Polish verb's aspect partner: "perfective zrobić" for robić. Missing in facts kept before it was read. */
  partner?: { aspect: 'perfective' | 'imperfective'; word: string } | null;
  /** An Arabic word's root letters, from the section's root box: "ك ت ب". */
  root?: string | null;
}

/** A gender abbreviation's title starts with its gender: "masculine gender", Polish "masculine inanimate gender". */
const GENDER_WORDS: Record<string, Gender> = { masculine: 'm', feminine: 'f', neuter: 'n', common: 'c' };

function genderOf(title: string | null): Gender | undefined {
  if (!title || !/\bgender$/.test(title)) return undefined;
  return GENDER_WORDS[title.split(' ')[0] ?? ''];
}

function headingText(element: Element): string | null {
  if (/^H[2-6]$/.test(element.tagName)) return element.textContent?.trim() ?? '';
  if (element.classList.contains('mw-heading')) return element.querySelector('h2, h3, h4, h5, h6')?.textContent?.trim() ?? '';
  return null;
}

/** The text of the bold form after an italic label in a headword line ("plural", "hanja"), else null. */
function labelledForm(line: Element, label: string): string | null {
  for (const italic of line.querySelectorAll('i')) {
    if (italic.textContent?.trim() !== label) continue;
    let next = italic.nextElementSibling;
    while (next && next.tagName !== 'B') next = next.nextElementSibling;
    const text = next?.textContent?.trim();
    if (text) return text;
  }
  return null;
}

/** Kinds of word not made from a root: Arabic grammar words. */
const ROOTLESS = /^(?:conjunction|preposition|particle|pronoun|determiner|interjection|article|postposition)$/iu;

/**
 * Which Arabic root box (ar-rootbox, a link to the root's appendix page) a headword line stands under. Wiktionary puts
 * a box in the first etymology of a root and seldom repeats it in the later ones of the same root (تراجع: the verb's
 * box, then "verbal noun of تَرَاجَعَ" under Etymology 2), so a box holds for the headwords after it, until an
 * etymology with a box of its own (مصر: م ص ر, then ص ر ر under Etymology 3). A headword before every box has one only
 * when the first box starts with its first letter (laterRoot):
 * أَسَد "lion" is not of س د د, the root of the أَسَدّ under Etymology 2 (Arabic starter check, 18 Dec 2026). An
 * etymology's later boxes (أَنَّ lists ء ن ن and ه م م) do not replace its first.
 */
class RootBoxes {
  current: string | null = null;
  private etymology: string | null = null;
  private boxed: string | null | undefined = undefined;

  /** The page's first box, for a headword before every box (see laterRoot). */
  first: string | null = null;

  heading(text: string): void {
    const major = /^Etymology\s+(\d+)/iu.exec(text)?.[1];
    if (major !== undefined && major !== this.etymology) this.etymology = major;
  }

  element(element: Element): void {
    const letters = element.querySelector('a[title^="Appendix:Arabic roots/"]')?.textContent?.trim();
    if (!letters) return;
    this.first ??= letters;
    if (this.boxed === this.etymology) return;
    this.boxed = this.etymology;
    this.current = letters;
  }
}

/**
 * The page's first root box for a headword that stands before every box, when the root starts with the headword's
 * first letter: جَدَّة "grandmother" is of ج د د, whose box Wiktionary puts under Etymology 2 only. أَسَد "lion" is not
 * of س د د for the same reason that rule keeps it from the box: its first letter is not the root's.
 */
function laterRoot(line: Element, first: string | null): string | null {
  const headword = line.querySelector('.headword')?.textContent ?? line.textContent ?? '';
  const letter = (text: string) => [...text.normalize('NFC').replace(/[\u064B-\u0652\u0670\u0640]/gu, '').trim()][0]?.replace(/[أإآ]/u, 'ء');
  return first !== null && letter(headword) !== undefined && letter(headword) === letter(first) ? first : null;
}

/** The facts of each headword line in a language section's HTML (a section answer of the MediaWiki API). */
export function headFactsFromSectionHtml(data: unknown): HeadFacts[] {
  const root = sectionRoot(data);
  if (!root) return [];
  const facts: HeadFacts[] = [];
  const beforeEveryBox: { fact: HeadFacts; line: Element }[] = [];
  let heading = '';
  const roots = new RootBoxes();
  for (const element of root.children) {
    const text = headingText(element);
    if (text !== null) {
      heading = text;
      roots.heading(text);
      continue;
    }
    roots.element(element);
    const line = element.querySelector('.headword-line') ?? (element.querySelector('.headword') ? element : null);
    if (!line) continue;
    const abbrs = [...line.querySelectorAll('.gender abbr')];
    const genders = abbrs.map((abbr) => genderOf(abbr.getAttribute('title'))).filter((g): g is Gender => g !== undefined);
    const pluralNoun = abbrs.some((abbr) => abbr.getAttribute('title') === 'plural number');
    const plural = line.querySelector('b.p-form-of')?.textContent?.trim() || labelledForm(line, 'plural');
    const perfective = labelledForm(line, 'perfective');
    const imperfective = perfective ? null : labelledForm(line, 'imperfective');
    const partner = perfective ? { aspect: 'perfective' as const, word: perfective } : imperfective ? { aspect: 'imperfective' as const, word: imperfective } : null;
    // A grammar word (أَنْ, مِنْ, بَلْ) is not made from a root, whatever box stands in its etymology.
    const rootLetters = ROOTLESS.test(heading) ? null : roots.current;
    const fact = { partOfSpeech: heading, genders, pluralNoun, plural: plural || null, hanja: labelledForm(line, 'hanja'), partner, root: rootLetters };
    facts.push(fact);
    if (rootLetters === null && roots.first === null && !ROOTLESS.test(heading)) beforeEveryBox.push({ fact, line });
  }
  for (const { fact, line } of beforeEveryBox) fact.root = laterRoot(line, roots.first);
  return facts;
}

/** The facts for the part of speech shown (a noun's), else the first line's when no part of speech is known. */
export function factsFor(all: readonly HeadFacts[], partOfSpeech: string | null): HeadFacts | null {
  if (partOfSpeech) return all.find((f) => f.partOfSpeech.toLowerCase() === partOfSpeech.toLowerCase()) ?? null;
  return all[0] ?? null;
}

const VOWEL_START = /^[aeiouàâäéèêëîïôöùûüœæhAEIOUÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆH]/;

/**
 * The article a dictionary or a textbook prints before a noun of this gender, as the reader would learn it; null where
 * the language has none, the gender is not one, or the noun has two (el/la mar). `plural`: the noun as printed is a
 * plural, which takes the plural article: "las manzanas", not "la manzanas" (Ane, 10 Dec 2026); null where the
 * language's plural takes none (Norwegian, Swedish, Danish).
 */
export function articleFor(language: string, word: string, genders: readonly Gender[], plural = false): string | null {
  if (genders.length !== 1) return null;
  const g = genders[0]!;
  return plural ? pluralArticle(language, word, g) : singularArticle(language, word, g);
}

/** The parts a Spanish word is spoken in, by its vowels: a-gua, au-la, a-or-ta. */
const SPANISH_VOWELS = /[iuü]?[aeo][iuy]?|[iuü]+/g;

/** Feminine nouns with "la" before a stressed "a": two letters' names, women (la árbitra), and an English word said "eil". */
const LA_BEFORE_STRESSED_A = new Set(['hache', 'alfa', 'árbitra', 'angla', 'ale']);

/**
 * Whether a Spanish feminine noun takes "el" in the singular, because it begins with a stressed "a", also after a
 * silent h: "el agua, las aguas". Without an accent, a word that ends in a vowel, n or s is stressed on the part
 * before its last. Of a noun of several words the first counts (el arma blanca), unless it is an adjective (la alta mar).
 */
function takesElThoughFeminine(noun: string): boolean {
  const [first = '', ...rest] = noun.toLowerCase().split(' ');
  if (LA_BEFORE_STRESSED_A.has(first) || (first === 'alta' && rest.length > 0) || noun === 'alma mater') return false;
  if (/^h?á/.test(first)) return true;
  return /^h?a.*[aeouins]$/.test(first) && !/[áéíóú]/.test(first) && first.match(SPANISH_VOWELS)?.length === 2;
}

/**
 * The gender to say after a noun whose article does not show it: "el agua" alone would teach that agua is masculine.
 * Null where the article shows it, or the noun has none.
 */
export function genderBehindArticle(language: string, word: string, genders: readonly Gender[], plural = false): 'feminine' | null {
  const hidden = primaryLanguage(language) === 'es' && genders.length === 1 && genders[0] === 'f' && !plural && takesElThoughFeminine(word);
  return hidden ? 'feminine' : null;
}

function pluralArticle(language: string, word: string, g: Gender): string | null {
  switch (primaryLanguage(language)) {
    case 'es':
      return g === 'm' ? 'los' : g === 'f' ? 'las' : null;
    case 'pt':
      return g === 'm' ? 'os' : g === 'f' ? 'as' : null;
    case 'fr':
      return g === 'm' || g === 'f' ? 'les' : null;
    case 'it':
      if (g === 'f') return 'le';
      if (g !== 'm') return null;
      return /^([aeiou]|s[^aeiou]|z|gn|ps|x|y)/i.test(word) ? 'gli' : 'i';
    case 'de':
      return g === 'm' || g === 'f' || g === 'n' ? 'die' : null;
    case 'nl':
      return g === 'm' || g === 'f' || g === 'n' || g === 'c' ? 'de' : null;
    default:
      return null;
  }
}

function singularArticle(language: string, word: string, g: Gender): string | null {
  switch (primaryLanguage(language)) {
    case 'es':
      return g === 'm' || (g === 'f' && takesElThoughFeminine(word)) ? 'el' : g === 'f' ? 'la' : null;
    case 'pt':
      return g === 'm' ? 'o' : g === 'f' ? 'a' : null;
    case 'fr':
      if (VOWEL_START.test(word)) return g === 'm' || g === 'f' ? 'l’' : null;
      return g === 'm' ? 'le' : g === 'f' ? 'la' : null;
    case 'it':
      if (/^[aeiouAEIOU]/.test(word)) return g === 'm' || g === 'f' ? 'l’' : null;
      if (g === 'm') return /^(s[^aeiou]|z|gn|ps|x|y)/i.test(word) ? 'lo' : 'il';
      return g === 'f' ? 'la' : null;
    case 'de':
      return g === 'm' ? 'der' : g === 'f' ? 'die' : g === 'n' ? 'das' : null;
    case 'nl':
      return g === 'n' ? 'het' : g === 'm' || g === 'f' || g === 'c' ? 'de' : null;
    case 'sv':
      return g === 'n' ? 'ett' : g === 'c' ? 'en' : null;
    case 'da':
      return g === 'n' ? 'et' : g === 'c' ? 'en' : null;
    case 'nb':
    case 'no':
      return g === 'm' ? 'en' : g === 'f' ? 'ei' : g === 'n' ? 'et' : null;
    default:
      return null;
  }
}

/**
 * Whether a word class is a name's: "Proper noun" (Wiktionary's heading), "Name" (the offline dictionary's). A name
 * takes no article and no plural on the low line: "Tomás", not "el Tomás"; "Ximena", not "la Ximena" (17 Dec 2026).
 */
export function isProperNoun(partOfSpeech: string | null | undefined): boolean {
  return partOfSpeech != null && /^(?:proper noun|name)$/iu.test(partOfSpeech.trim());
}

/** Languages whose low line shows a noun's article (WP4); German shows its plural too. */
export const ARTICLE_LANGUAGES = new Set(['es', 'pt', 'fr', 'it', 'de', 'nl', 'sv', 'da', 'nb', 'no']);
