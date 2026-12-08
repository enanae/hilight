/**
 * What a dictionary prints next to a noun, read from the headword line of the language's section of its Wiktionary
 * page (word panel round, story WP4): its gender, which gives the article the low word panel sets before it ("la
 * casa", "die Ausnahme"), its plural (German: "· plural Ausnahmen"), and a Korean word's hanja ("후회(後悔)").
 */
import { sectionRoot } from './wiktionary-page';

export type Gender = 'm' | 'f' | 'n' | 'c';

export interface HeadFacts {
  /** The heading the headword line stands under: "Noun", "Verb". */
  partOfSpeech: string;
  genders: Gender[];
  plural: string | null;
  hanja: string | null;
}

const GENDER_TITLES: Record<string, Gender> = {
  'masculine gender': 'm',
  'feminine gender': 'f',
  'neuter gender': 'n',
  'common gender': 'c',
};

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

/** The facts of each headword line in a language section's HTML (a section answer of the MediaWiki API). */
export function headFactsFromSectionHtml(data: unknown): HeadFacts[] {
  const root = sectionRoot(data);
  if (!root) return [];
  const facts: HeadFacts[] = [];
  let heading = '';
  for (const element of root.children) {
    const text = headingText(element);
    if (text !== null) {
      heading = text;
      continue;
    }
    const line = element.querySelector('.headword-line') ?? (element.querySelector('.headword') ? element : null);
    if (!line) continue;
    const genders = [...line.querySelectorAll('.gender abbr')].map((abbr) => GENDER_TITLES[abbr.getAttribute('title') ?? '']).filter((g): g is Gender => g !== undefined);
    const plural = line.querySelector('b.p-form-of')?.textContent?.trim() || labelledForm(line, 'plural');
    facts.push({ partOfSpeech: heading, genders, plural: plural || null, hanja: labelledForm(line, 'hanja') });
  }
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
 * the language has none, the gender is not one, or the noun has two (el/la mar).
 */
export function articleFor(language: string, word: string, genders: readonly Gender[]): string | null {
  if (genders.length !== 1) return null;
  const g = genders[0]!;
  switch (language.split('-')[0]) {
    case 'es':
      return g === 'm' ? 'el' : g === 'f' ? 'la' : null;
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

/** Languages whose low line shows a noun's article (WP4); German shows its plural too. */
export const ARTICLE_LANGUAGES = new Set(['es', 'pt', 'fr', 'it', 'de', 'nl', 'sv', 'da', 'nb', 'no']);
