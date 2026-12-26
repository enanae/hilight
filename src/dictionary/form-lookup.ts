/**
 * Looking up one form of a word: its page in the dictionary, without the definitions kept from before, the word's other
 * forms or its dictionary form. lookup.ts decides which forms are asked for, and in what order (firstSettled).
 */
import type { DictionaryEntry, LookupResult } from '../types';
import { customUrl, parseCustom } from './custom';
import { arabicAfterFuture, arabicJoinedReading, arabicWithMy } from './fallback-forms';
import { printOfForm, sectionsForPrint, type PrintRules } from './arabic-vowels';
import { fetchJson } from './fetch-json';
import type { Limit } from '../limiter';
import { entryFrom } from './wiktionary';
import { commonWords } from '../phrases/grammar-words';
import { withUsualLemma } from './usual-lemma';
import { fetchWiktionary, type RequestOptions, type WiktionaryAnswer } from './wiktionary-lookup';
import { chineseInCommonReadingOrder } from './chinese-reading-order';

/** A controller that is aborted with `signal` too; `release` stops following it. */
export function follow(signal: AbortSignal | undefined): { controller: AbortController; release: () => void } {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  return { controller, release: () => signal?.removeEventListener('abort', abort) };
}

export type FormLookup = (signal: AbortSignal) => Promise<LookupResult>;

/**
 * The pages one lookup has read, so that it reads none twice: a vowelled print whose page has no line with its vowels
 * reads the same page again whole (أُحِبُّ on أحب), two requests and their round trips more, one after the other, on a
 * word that already took two (Arabic starter, 18 Dec 2026). Failed reads are not kept.
 */
export type PageReads = Map<string, Promise<WiktionaryAnswer>>;

function readOnce(reads: PageReads | undefined, language: string, word: string, options: RequestOptions): Promise<WiktionaryAnswer> {
  if (!reads) return fetchWiktionary(language, word, options);
  const key = `${word}\n${options.headwords === true}`;
  const kept = reads.get(key);
  if (kept) return kept;
  const read = fetchWiktionary(language, word, options);
  reads.set(key, read);
  void read.then((answer) => answer.kind === 'failed' && reads.delete(key), () => reads.delete(key));
  return read;
}

/**
 * One form looked up in a custom dictionary or on Wiktionary, without cache, fallbacks and lemma definitions.
 * `vowelled`: the word as printed with its vowels, read from the page first; `wholePage` keeps every line of it.
 */
export function formLookup(
  language: string,
  word: string,
  template: string | null,
  limit: Limit,
  vowelled: string | null = null,
  wholePage = false,
  rules: PrintRules = {},
  reads?: PageReads,
): FormLookup {
  return async (signal) => {
    if (template) {
      const fetched = await limit(() => fetchJson(customUrl(template, language, word), signal));
      if (fetched.kind === 'offline' || fetched.kind === 'timeout') return { ok: false, reason: fetched.kind };
      const entry = fetched.kind === 'data' ? parseCustom(fetched.data, word) : null;
      return entry ? { ok: true, entry } : { ok: false, reason: 'not-found' };
    }
    const answer = await readOnce(reads, language, word, { signal, limit, headwords: vowelled !== null });
    if (answer.kind === 'failed' && answer.reason !== 'unreadable') return { ok: false, reason: answer.reason };
    // A word printed with its vowels keeps only the lines that may be about it (see arabic-vowels.ts).
    const sections = answer.kind !== 'found' ? [] : vowelled && !wholePage ? sectionsForPrint(answer.sections, vowelled, rules) : answer.sections;
    const entry = answer.kind === 'found' ? entryFrom(sections, answer.word, commonWords(language), language) : null;
    if (entry && answer.kind === 'found' && answer.offline) entry.offline = true;
    return entry ? { ok: true, entry: await chineseInCommonReadingOrder(language, withUsualLemma(language, entry)) } : { ok: false, reason: 'not-found' };
  };
}

/** Whether every line of the entry names a form of a verb: a reading the print's other readings go before. */
export function onlyVerbForms(entry: DictionaryEntry): boolean {
  return entry.definitions.length > 0 && entry.definitions.every((d) => d.formOf && /^verb$/iu.test(d.partOfSpeech));
}

/** The lookup of a shorter form of an Arabic word, found only when it reads as the word with something joined to it (arabicJoinedReading). */
export function joinedReading(language: string, word: string, form: string, template: string | null, limit: Limit): FormLookup {
  const lookup = formLookup(language, form, template, limit);
  return async (signal) => {
    const found = await lookup(signal);
    return found.ok && !arabicJoinedReading(word, form, found.entry) ? { ok: false, reason: 'not-found' } : found;
  };
}

/** A shorter form of a vowelled print looked up by the print's own vowels on it (printOfForm), or as it is. */
export function vowelledFormLookup(language: string, form: string, template: string | null, limit: Limit, vowelled: string, present: boolean): FormLookup {
  const print = printOfForm(vowelled, form);
  if (print === null) return formLookup(language, form, template, limit);
  // After the future's سَ a verb is a present, never the past a page heads with (سَأقْرَأ with no last vowel too).
  const future = arabicAfterFuture(vowelled, form);
  return formLookup(language, form, template, limit, print, false, { strictEnd: future, noVerbs: arabicWithMy(vowelled, form), present: present || future });
}

/**
 * Start every lookup at once and return the result of the first one, in the
 * given order, that is not a not-found; the lookups after it are cancelled,
 * and all of them when `signal` aborts.
 */
export async function firstSettled(lookups: FormLookup[], signal: AbortSignal | undefined): Promise<LookupResult> {
  const { controller, release } = follow(signal);
  const pending = lookups.map((lookup) => lookup(controller.signal));
  let result: LookupResult = { ok: false, reason: 'not-found' };
  try {
    for (const next of pending) {
      result = await next;
      if (result.ok || result.reason !== 'not-found') break;
    }
  } finally {
    controller.abort();
    release();
  }
  return result;
}
