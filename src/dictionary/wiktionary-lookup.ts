import { askLater } from './asked-later';
import { endpointPaused, pauseEndpoint } from './definition-endpoint';
import type { Fetched } from './fetch-json';
import type { Limit } from '../limiter';
import { deviceSaysOffline, isOnline } from './network';
import { offlineSections } from './offline-dictionary';
import { fetchWiktionaryJson } from './wiktionary-client';
import { descriptionOf } from '../languages/all';
import { type Section, nameOnWiktionary, sectionNames, sectionsFor, wiktionaryUrl } from './wiktionary';
import {
  isSplitPage,
  languageSectionIndex,
  pageSectionsUrl,
  sectionRoot,
  sectionsFromPageHtml,
  sectionTextUrl,
  subpageFor,
  subpagesUrl,
} from './wiktionary-page';
import { listsForm, searchCandidates, searchFindsForm, searchUrl } from './wiktionary-search';
import { seeSections, seeTarget } from './wiktionary-see';
import { starterSections } from './starter-definitions';

export type WiktionaryAnswer =
  /** `word`: the page the sections come from, which differs from the word asked for after a "see" pointer. */
  /** `offline`: the answer is the downloaded dictionary's (offline-dictionary.ts), given before Wiktionary is asked. */
  | { kind: 'found'; word: string; sections: Section[]; offline?: true }
  | { kind: 'missing'; offline?: true }
  /** `unreadable`: an error status other than 404, or a body that is not JSON. */
  | { kind: 'failed'; reason: 'offline' | 'timeout' | 'unreadable' };

type Failed = Extract<WiktionaryAnswer, { kind: 'failed' }>;

/** One page's answer, before a "see" pointer is followed. */
type PageAnswer = WiktionaryAnswer | { kind: 'see'; target: string };

/**
 * The definition endpoint's answer. `refused`: it answered with an error, a body that is not JSON, or no connection,
 * so the page may answer in its place. A timeout is no refusal: the reader has waited 8 seconds already.
 */
type EndpointAnswer = WiktionaryAnswer | { kind: 'refused'; failure: Failed };

export interface RequestOptions {
  signal?: AbortSignal | undefined;
  /** Caps how many requests run at once. */
  limit?: Limit | undefined;
  /**
   * Read the page itself first, for the headword of each part of speech (see Section.headword), and the definition
   * endpoint only when the page has no entry: for an Arabic word printed with its vowels (see arabic-vowels.ts).
   */
  headwords?: boolean | undefined;
  /** Wiktionary's own answer is wanted, to be stored as such: the downloaded dictionary is passed over. */
  passDownload?: boolean | undefined;
}

const MISSING = { kind: 'missing' } as const;

/** Whether the language's words in running text are seldom in the definition endpoint, so that the page is asked for at the same time instead of after the endpoint's 404. */
function asksForPageAtOnce(language: string): boolean {
  const answer = descriptionOf(language)?.definitions?.askForPageAtOnce;
  return typeof answer === 'object' && answer.value === 'yes';
}

/** Hiragana and katakana only, with the long-vowel mark and the iteration marks. */
const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

/** Words known to have no entry in a language, for the session; the key is language and word. */
const misses = new Set<string>();

/** Forget the words remembered as missing. */
export function forgetMisses(): void {
  misses.clear();
  cameLater.clear();
}

function notData(fetched: Exclude<Fetched, { kind: 'data' }>): Failed {
  if (fetched.kind === 'offline' || fetched.kind === 'timeout') return { kind: 'failed', reason: fetched.kind };
  // "Too many requests" and server errors pass; they are reported like a slow answer, which offers a retry.
  const busy = fetched.kind === 'status' && (fetched.status === 429 || fetched.status >= 500);
  return { kind: 'failed', reason: busy ? 'timeout' : 'unreadable' };
}

function get(url: string, options: RequestOptions): Promise<Fetched> {
  const request = () => fetchWiktionaryJson(url, options.signal);
  return options.limit ? options.limit(request) : request();
}

/**
 * A language's section of a word's page, read through the MediaWiki API: the
 * page's section list, then the section's HTML. On a split page the language
 * is looked for on the subpage whose range covers its name.
 */
async function fetchFromPage(languageNames: readonly string[], word: string, options: RequestOptions): Promise<PageAnswer> {
  const languageName = languageNames[0] ?? '';
  if (FIRST_SECTION.has(languageName)) {
    const first = await fromFirstSection(languageName, word, options);
    if (first !== null) return first;
  }
  let page = word;
  let fetched = await get(pageSectionsUrl(page), options);
  if (fetched.kind !== 'data') return notData(fetched);
  let index = languageSectionIndex(fetched.data, languageNames);

  if (index === null && isSplitPage(fetched.data)) {
    const subpages = await get(subpagesUrl(word), options);
    if (subpages.kind !== 'data') return notData(subpages);
    const subpage = subpageFor(subpages.data, word, languageName);
    if (!subpage) return MISSING;
    page = subpage;
    fetched = await get(pageSectionsUrl(page), options);
    if (fetched.kind !== 'data') return notData(fetched);
    index = languageSectionIndex(fetched.data, languageNames);
  }
  if (index === null) return MISSING;

  const text = await get(sectionTextUrl(page, index), options);
  if (text.kind !== 'data') return notData(text);
  const sections = [...sectionsFromPageHtml(text.data), ...seeSections(text.data)];
  if (sections.length > 0) return { kind: 'found', word, sections };
  const target = seeTarget(text.data);
  return target ? { kind: 'see', target } : MISSING;
}

/**
 * Languages whose section is the page's first on nearly every page that has one: Arabic comes before the other
 * languages written in its script (Persian, Urdu, Ottoman Turkish…) in Wiktionary's order. Measured on 162 Arabic
 * pages of the Arabic starter (18 Dec 2026): Arabic was the first section on 159. Their first section is asked for at
 * once, without the page's list of sections first: one request and its round trip instead of two, one after the other.
 */
const FIRST_SECTION = new Set(['Arabic']);

/** The text of the first level-2 heading of a section's HTML, past the page's table of contents. */
function firstHeading(html: string): string | null {
  for (const m of html.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gu)) {
    if (m[1]!.includes('mw-toc-heading')) continue;
    return m[2]!.replace(/<[^>]*>/gu, '').trim();
  }
  return null;
}

/**
 * The language's section read as the page's first section; missing when the page does not exist; null when the first
 * section is another language's (or the answer is not one), so that the page's list of sections is read as usual.
 */
async function fromFirstSection(languageName: string, word: string, options: RequestOptions): Promise<PageAnswer | null> {
  const text = await get(sectionTextUrl(word, '1'), options);
  if (text.kind !== 'data') return notData(text);
  const data = text.data as { error?: { code?: string }; parse?: { text?: { '*'?: string } } };
  if (data.error?.code === 'missingtitle') return MISSING;
  const html = data.parse?.text?.['*'];
  if (typeof html !== 'string' || firstHeading(html) !== languageName) return null;
  const sections = [...sectionsFromPageHtml(text.data), ...seeSections(text.data)];
  if (sections.length > 0) return { kind: 'found', word, sections };
  const target = seeTarget(text.data);
  return target ? { kind: 'see', target } : MISSING;
}

/** The definition endpoint's answer; `missing` covers a 404 and an answer without the language. */
async function askEndpoint(language: string, word: string, options: RequestOptions): Promise<EndpointAnswer> {
  const fetched = await get(wiktionaryUrl(word), options);
  if (fetched.kind === 'data') {
    const sections = sectionsFor(fetched.data, language);
    return sections.length > 0 ? { kind: 'found', word, sections } : MISSING;
  }
  if (fetched.kind === 'status' && fetched.status === 404) return MISSING;
  const failure = notData(fetched);
  return fetched.kind === 'timeout' || options.signal?.aborted ? failure : { kind: 'refused', failure };
}

/** The definition endpoint's answer, with nothing to fall back on. */
async function fetchDefinition(language: string, word: string, options: RequestOptions): Promise<WiktionaryAnswer> {
  const answer = await askEndpoint(language, word, options);
  return answer.kind === 'refused' ? answer.failure : answer;
}

/**
 * The page's answer once the definition endpoint refused: the endpoint's
 * failure stands when the page fails too (offline, say). When the page
 * answers, the endpoint is left alone for a while (see definition-endpoint.ts).
 */
function inPlaceOfEndpoint(refused: { failure: Failed }, fromPage: PageAnswer): PageAnswer {
  if (fromPage.kind === 'failed') return refused.failure;
  pauseEndpoint();
  return fromPage;
}

/**
 * One page's entry in a language. The definition endpoint is asked first; when
 * it answers 404 (it does so for some existing pages) or answers without the
 * language (it gives only English for pages with very many languages), the
 * page itself is read. The page is also read when the endpoint refuses (an
 * error status, no connection), and only the page while the endpoint is left
 * alone. In some languages both are asked at once (asksForPageAtOnce), and the
 * page request is cancelled when the endpoint has the entry.
 */
async function fetchPage(language: string, word: string, options: RequestOptions): Promise<PageAnswer> {
  const names = sectionNames(language);
  if (names.length === 0) return fetchDefinition(language, word, options);
  if (endpointPaused()) return fetchFromPage(names, word, options);
  // A Japanese word in kana only: the definition endpoint leaves out the page's "see" box, which lists the words it
  // may be written as (つく: 付く, 着く, 突く…), so it answers with the page's few other lines (つく: "a rafter"). The
  // page is read first.
  if (options.headwords || (language === 'ja' && KANA_ONLY.test(word))) {
    const fromPage = await fetchFromPage(names, word, options);
    return fromPage.kind === 'missing' ? fetchDefinition(language, word, options) : fromPage;
  }
  if (!asksForPageAtOnce(language)) {
    const answer = await askEndpoint(language, word, options);
    if (answer.kind === 'missing') return fetchFromPage(names, word, options);
    if (answer.kind === 'refused') return inPlaceOfEndpoint(answer, await fetchFromPage(names, word, options));
    return answer;
  }
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (options.signal?.aborted) cancel();
  options.signal?.addEventListener('abort', cancel);
  try {
    const fromPage = fetchFromPage(names, word, { ...options, signal: controller.signal });
    const answer = await askEndpoint(language, word, options);
    if (answer.kind === 'found') {
      controller.abort();
      return answer;
    }
    return answer.kind === 'refused' ? inPlaceOfEndpoint(answer, await fromPage) : await fromPage;
  } finally {
    options.signal?.removeEventListener('abort', cancel);
  }
}

/** Wiktionary's pages that came after the reader had the downloaded dictionary's answer, for the next look. */
const cameLater = new Map<string, WiktionaryAnswer>();
const CAME_LATER_KEPT = 200;

/**
 * A word's entry in a language. A dictionary the reader downloaded answers first, with or without a connection: asked
 * only when Wiktionary failed, it left a reader who had it waiting for the connection at every new word (Ane, 1 Jan
 * 2027: "even if i download wiktionary i still have to wait"). Wiktionary is then asked for the same page when nobody
 * waits, since its page also has readings and headwords, and the next look shows that. A word the download lacks is
 * looked up on Wiktionary at once, and remembered for the session when it has no entry there either.
 */
export async function fetchWiktionary(language: string, word: string, options: RequestOptions = {}): Promise<WiktionaryAnswer> {
  const key = `${language}\n${word}${options.headwords ? '\nheadwords' : ''}`;
  const known = misses.has(key) ? MISSING : (cameLater.get(key) ?? (await fromStarterBook(language, word)));
  if (known) return known;
  const downloaded = options.passDownload ? null : await fromDownloadedDictionary(language, word);
  if (!downloaded || (downloaded.kind === 'missing' && isOnline())) {
    const answer = await askWiktionary(language, word, options);
    if (answer.kind === 'missing') misses.add(key);
    return answer.kind === 'failed' && !options.signal?.aborted ? (downloaded ?? answer) : answer;
  }
  if (isOnline()) askLater(key, () => keepForNextLook(key, askWiktionary(language, word, { headwords: options.headwords })));
  return downloaded;
}

async function keepForNextLook(key: string, asked: Promise<WiktionaryAnswer>): Promise<void> {
  const answer = await asked;
  if (answer.kind !== 'found') return;
  cameLater.set(key, answer);
  if (cameLater.size > CAME_LATER_KEPT) cameLater.delete(cameLater.keys().next().value!);
}

/**
 * A word's entry on the English Wiktionary itself. When the language's section only points to another page ("see 電話"),
 * that page is read instead, one hop and no further.
 */
async function askWiktionary(language: string, word: string, options: RequestOptions = {}): Promise<WiktionaryAnswer> {
  let answer = await fetchPage(language, word, options);
  if (answer.kind === 'see') answer = await fetchPage(language, answer.target, options);
  if (answer.kind === 'see') answer = MISSING;
  return answer;
}

/**
 * The word's entry from the open starter book's own definitions (starter-definitions.ts), or that there is none; null for
 * a word the book does not ask for. Given with no connection, it says nothing about there being one.
 */
async function fromStarterBook(language: string, word: string): Promise<WiktionaryAnswer | null> {
  const sections = await starterSections(language, word);
  if (sections === null) return null;
  const offline = deviceSaysOffline() && { offline: true as const };
  return sections.length > 0 ? { kind: 'found', word, sections, ...offline } : { ...MISSING, ...offline };
}

/**
 * The word's entry from the language's dictionary on the device (offline-dictionary.ts): null when none is downloaded.
 */
async function fromDownloadedDictionary(language: string, word: string): Promise<WiktionaryAnswer | null> {
  const sections = await offlineSections(language, word).catch(() => null);
  if (sections === null) return null;
  return sections.length > 0 ? { kind: 'found', word, sections, offline: true } : { kind: 'missing', offline: true };
}

/** Search results read before giving up: one that only quotes the form may come before the dictionary form. */
const MAX_SEARCH_PAGES = 2;

/**
 * The entry of the dictionary form of an inflected form without a page of
 * its own, found through Wiktionary's search (see wiktionary-search.ts): the
 * search, then the language's section of the pages it returns (see
 * searchCandidates) in order, at most 2 of them, so five requests at most.
 * A page counts only when its section lists the form in an inflection table
 * or headword line. `word` is the page found. Missing for a language whose
 * search was not measured to work (searchFindsForm); a word searched for in vain is remembered for the session.
 */
export async function fetchBySearch(language: string, word: string, options: RequestOptions = {}): Promise<WiktionaryAnswer> {
  const name = nameOnWiktionary(language);
  if (!name || !searchFindsForm(language)) return MISSING;
  const key = `search\n${language}\n${word}`;
  // A starter book's word without a page is known to have none: nobody waits for a search.
  if (misses.has(key) || (await starterSections(language, word)) !== null) return MISSING;
  const found = await get(searchUrl(name, word), options);
  if (found.kind !== 'data') return notData(found);
  for (const page of searchCandidates(found.data, word, language).slice(0, MAX_SEARCH_PAGES)) {
    const list = await get(pageSectionsUrl(page), options);
    if (list.kind !== 'data') return notData(list);
    const index = languageSectionIndex(list.data, name);
    if (index === null) continue;
    const text = await get(sectionTextUrl(page, index), options);
    if (text.kind !== 'data') return notData(text);
    const root = sectionRoot(text.data);
    const sections = root && listsForm(root, word, language) ? sectionsFromPageHtml(text.data) : [];
    if (sections.length > 0) return { kind: 'found', word: page, sections };
  }
  misses.add(key);
  return MISSING;
}
