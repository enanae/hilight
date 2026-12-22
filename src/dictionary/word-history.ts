/**
 * Fetching a word's history for its page in Vocabulary (story WH3): the language's section of the word's Wiktionary
 * page, read by wiktionary-history.ts. Asked for only when the page is opened, one word at a time. A history seen once
 * is kept on this device, so it shows again without a connection; a word with none is kept too, so it costs no second
 * request.
 */
import type { Fetched } from './fetch-json';
import { sectionNames, WIKTIONARY_LANGUAGE_NAMES } from './wiktionary';
import { fetchWiktionaryJson } from './wiktionary-client';
import { headFactsFromSectionHtml, type HeadFacts } from './head-facts';
import { historiesFromSectionHtml, type HistoryGroup } from './wiktionary-history';
import { languageSectionIndex, pageSectionsUrl, sectionTextUrl } from './wiktionary-page';
import { seeTarget } from './wiktionary-see';
import { primaryLanguage } from '../text/word-key';

/**
 * Whether a Chinese or Japanese word with no history on its page is still drawn as the characters it is written with
 * (喜歡: 喜 "happy" + 歡 "joyful"), each with its reading and meaning: two Han characters or more. Wiktionary gives
 * few compounds of everyday Chinese an etymology (媽媽, 喜歡, 動物: half the starter's first page, 10 Dec 2026), yet
 * its characters are the word's story a reader can use.
 */
export function drawnAsCharacters(language: string, word: string): boolean {
  return /^(ja|zh)/.test(language) && [...word].filter((c) => /\p{Script=Han}/u.test(c)).length >= 2;
}

export type HistoryAnswer =
  | { kind: 'found'; groups: HistoryGroup[] }
  /** The page or the language's section has no history (or no page at all). */
  | { kind: 'none' }
  /** Not reachable now: offline, slow or busy. Nothing is shown, and the next opening asks again. */
  | { kind: 'failed' };

/**
 * Version 2 reads a history told as dates of first record as steps (Korean native words, 8 Dec 2026); histories kept
 * under the first key were read without them, so they are dropped and fetched again. Version 3 leaves out Middle Korean
 * pitch dots, which showed as an empty box (8 Dec 2026). Version 4 reads the steps wherever the page's markup puts
 * them, and from the sentence's words when it marks none (azabache, 10 Dec 2026): histories kept as one sentence are
 * read again.
 */
const STORAGE_KEY = 'hilight-word-histories-4';
const OLD_KEYS = ['hilight-word-histories', 'hilight-word-histories-2', 'hilight-word-histories-3'];
/** Histories kept on the device, newest last. About 300 bytes each, so about 150 KB at most. */
const KEEP = 500;

type Kept = Record<string, HistoryGroup[]>;

const keyOf = (language: string, word: string) => `${language}\n${word}`;

function readKept(): Kept {
  try {
    for (const old of OLD_KEYS) localStorage.removeItem(old);
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Kept) : {};
  } catch {
    return {};
  }
}

function keep(key: string, groups: HistoryGroup[]): void {
  try {
    const kept = readKept();
    delete kept[key];
    kept[key] = groups;
    const keys = Object.keys(kept);
    for (const old of keys.slice(0, Math.max(0, keys.length - KEEP))) delete kept[old];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {
    // A full or blocked storage only means the history is asked for again next time.
  }
}

/** A history kept on this device, or undefined when it was never fetched. An empty list: the word has none. */
export function keptHistory(language: string, word: string): HistoryGroup[] | undefined {
  return readKept()[keyOf(language, word)];
}

const failed = (fetched: Fetched): HistoryAnswer => (fetched.kind === 'status' && fetched.status === 404 ? { kind: 'none' } : { kind: 'failed' });

type SectionAnswer = { kind: 'found'; data: unknown } | { kind: 'none' } | { kind: 'failed'; fetched: Fetched };

/** The language's section of the word's page, asked for once even when the history and the head facts both want it. */
const asking = new Map<string, Promise<SectionAnswer>>();

function languageSection(language: string, word: string, signal?: AbortSignal): Promise<SectionAnswer> {
  const key = keyOf(language, word);
  const running = asking.get(key);
  if (running) return running;
  const ask = (async (): Promise<SectionAnswer> => {
    const code = primaryLanguage(language);
    const names = WIKTIONARY_LANGUAGE_NAMES[language] ? sectionNames(language) : sectionNames(code);
    if (names.length === 0) return { kind: 'none' };
    const sections = await fetchWiktionaryJson(pageSectionsUrl(word), signal);
    if (sections.kind !== 'data') return { kind: 'failed', fetched: sections };
    const index = languageSectionIndex(sections.data, names);
    if (index === null) return { kind: 'none' };
    const text = await fetchWiktionaryJson(sectionTextUrl(word, index), signal);
    return text.kind === 'data' ? { kind: 'found', data: text.data } : { kind: 'failed', fetched: text };
  })();
  asking.set(key, ask);
  void ask.finally(() => asking.delete(key));
  return ask;
}

/**
 * The word's histories in the language, from the device when it has them, else from Wiktionary. A page that tells no
 * history and sends the reader to another spelling ("see 電話" from 电话, "see できる" from 出来る) gives that
 * spelling's, one hop and no further.
 */
export async function fetchWordHistory(language: string, word: string, signal?: AbortSignal): Promise<HistoryAnswer> {
  const key = keyOf(language, word);
  const known = keptHistory(language, word);
  if (known) return known.length > 0 ? { kind: 'found', groups: known } : { kind: 'none' };
  const section = await languageSection(language, word, signal);
  if (section.kind === 'failed') return failed(section.fetched);
  if (section.kind === 'none') {
    keep(key, []);
    return { kind: 'none' };
  }
  const code = primaryLanguage(language);
  let groups = historiesFromSectionHtml(section.data, code);
  keepFacts(key, headFactsFromSectionHtml(section.data));
  const target = groups.length === 0 ? seeTarget(section.data) : null;
  if (target && target !== word) {
    const there = await languageSection(language, target, signal);
    if (there.kind === 'failed') return failed(there.fetched);
    if (there.kind === 'found') groups = historiesFromSectionHtml(there.data, code);
  }
  keep(key, groups);
  return groups.length > 0 ? { kind: 'found', groups } : { kind: 'none' };
}

/** Head facts kept on the device (WP4), newest last; a word with none is kept as an empty list. About 60 bytes each. */
// -2 since the Polish aspect partner and the Arabic root were read too.
const FACTS_KEY = 'hilight-head-facts-3';
const KEEP_FACTS = 2000;

function readFacts(): Record<string, HeadFacts[]> {
  try {
    const raw = localStorage.getItem(FACTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, HeadFacts[]>) : {};
  } catch {
    return {};
  }
}

function keepFacts(key: string, facts: HeadFacts[]): void {
  try {
    const kept = readFacts();
    delete kept[key];
    kept[key] = facts;
    const keys = Object.keys(kept);
    for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_FACTS))) delete kept[old];
    localStorage.setItem(FACTS_KEY, JSON.stringify(kept));
  } catch {
    // A full or blocked storage only means the facts are asked for again next time.
  }
}

/** The word's head facts kept on this device, or undefined when they were never fetched. */
export function keptHeadFacts(language: string, word: string): HeadFacts[] | undefined {
  return readFacts()[keyOf(language, word)];
}

/** The word's head facts (WP4): its gender, plural and hanja, from the device when it has them, else from Wiktionary. */
export async function fetchHeadFacts(language: string, word: string, signal?: AbortSignal): Promise<HeadFacts[] | null> {
  const key = keyOf(language, word);
  const known = keptHeadFacts(language, word);
  if (known) return known;
  const section = await languageSection(language, word, signal);
  if (section.kind === 'failed') return null;
  if (section.kind === 'none') {
    keepFacts(key, []);
    return [];
  }
  const facts = headFactsFromSectionHtml(section.data);
  keepFacts(key, facts);
  if (keptHistory(language, word) === undefined) keep(key, historiesFromSectionHtml(section.data, primaryLanguage(language)));
  return facts;
}
