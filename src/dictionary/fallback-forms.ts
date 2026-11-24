/**
 * Other forms of a word to look up when the dictionary has no entry for the
 * form found in the text: per language, most likely first.
 */
import { withoutParticle } from './korean-particles';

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

const FORMS: Record<string, (word: string) => string[]> = {
  ar: arabicForms,
  de: capitalised,
  ko: withoutParticle,
};

/** The forms to try after `word` itself, without repeats and without the word itself. Empty for a language without rules. */
export function fallbackForms(language: string, word: string): string[] {
  const forms = FORMS[language]?.(word) ?? [];
  return [...new Set(forms)].filter((form) => form !== word);
}
