/**
 * Finding the dictionary form of an inflected form that has no page of its
 * own, through Wiktionary's full-text search. The search indexes the
 * inflection tables on each dictionary-form page, so searching for маленьком
 * among the Russian lemmas returns маленький. A page is taken only when the
 * form stands in an inflection table or the headword line of the language's
 * section: a page that only quotes the form in an example is not its
 * dictionary form.
 */
import { descriptionOf } from '../languages/all';
import { wordKeyOf } from '../text/word-key';
import { isRecord } from './wiktionary';

const API = 'https://en.wiktionary.org/w/api.php';

/**
 * Search results asked for. Pages that quote the form in an example often
 * come before its dictionary form (маленьком: разнохарактерный, паюсный,
 * хомяк, then маленький), so more than the first few are needed.
 */
const SEARCH_RESULTS = 10;
/** Letters a dictionary form must share with the start of the word. */
const SHARED_START = 2;

/**
 * Whether the search was measured to find the right dictionary form
 * far more often than a wrong one. On 20 forms each without an entry
 * (2026-11), right, wrong and nothing found: Russian 19, 0, 1; Hindi 18, 0, 2;
 * Finnish 19, 1, 0; Turkish 12, 1, 7. Left out: Norwegian 0 of 17 and Arabic
 * 0 of 20 found (their forms are not in the lemma pages' tables, or the
 * Arabic word starts with a prefix), German 4 of 20, Polish 0 of 4 (nearly
 * every Polish form has a page of its own).
 */
export function searchFindsForm(language: string): boolean {
  const answer = descriptionOf(language)?.definitions?.searchFindsForm;
  return typeof answer === 'object' && answer.value === 'yes';
}

/** The URL searching the language's lemma pages for a word. */
export function searchUrl(languageName: string, word: string): string {
  const params = {
    action: 'query',
    list: 'search',
    srsearch: `${word} incategory:"${languageName} lemmas"`,
    srnamespace: '0',
    srlimit: String(SEARCH_RESULTS),
    srprop: '',
    format: 'json',
    origin: '*',
  };
  return `${API}?${new URLSearchParams(params)}`;
}

/** The text as a word's key (src/text/word-key.ts): without the stress marks (Russian) and vowel marks and tatweel (Arabic) that tables print. */
function folded(text: string, language: string): string {
  return wordKeyOf(text, language);
}

function start(text: string, language: string): string {
  return [...folded(text, language)].slice(0, SHARED_START).join('');
}

/**
 * The pages of a search answer that may be the word's dictionary form, in the
 * search's order: those that are not the word itself and start with the same
 * 2 letters as the word (маленький for маленьком).
 */
export function searchCandidates(data: unknown, word: string, language: string): string[] {
  if (!isRecord(data) || !isRecord(data.query) || !Array.isArray(data.query.search)) return [];
  const wordStart = start(word, language);
  const titles: string[] = [];
  for (const result of data.query.search) {
    const title = isRecord(result) ? result.title : null;
    if (typeof title === 'string' && title !== word && start(title, language) === wordStart) titles.push(title);
  }
  return titles;
}

/** Where a page lists a word's forms. */
const FORM_PLACES = 'table, .NavFrame, .inflection-table, .headword-line';
/** Examples and quotations, which may use any word. */
const EXAMPLES = '.h-usage-example, .e-example, .h-quotation, .e-quotation, .citation-whole, dd, li ul, li dl';

/** Whether the form stands as a whole word in an inflection table or headword line under `root`, outside examples. */
export function listsForm(root: Element, form: string, language: string): boolean {
  const target = folded(form, language);
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const place = node.parentElement;
    if (!place?.closest(FORM_PLACES) || place.closest(EXAMPLES)) continue;
    if (folded(node.textContent ?? '', language).split(/[^\p{L}\p{M}\p{N}]+/u).includes(target)) return true;
  }
  return false;
}
