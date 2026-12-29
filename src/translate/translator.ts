/**
 * Sentence translation on the device, so the text goes nowhere. The one entry
 * point for the routes, tried in this order:
 * 1. the browser's own translator (Chrome and Edge on desktop), which
 *    downloads a language pair itself the first time it is used;
 * 2. Mozilla's Bergamot engine with Mozilla's models (bergamot.ts), when the
 *    build names a place to fetch the models from (VITE_TRANSLATION_MODELS)
 *    and both languages have a model: the reader is asked before the first
 *    download;
 * 3. none: the caller offers a link to a translation site instead.
 */
import { signal } from '@preact/signals';
import type { DownloadProgress, StoredData } from '../downloads/file-store';
import { removeStored, storedData } from './files';
export { TranslationDownloadError } from './files';
import { modelBase } from './model-base';
import { markedPieces, markedRun, markedSentence, markedWords, withoutTags, type SentencePiece } from './marked';
import { asEngineReadsIt } from './model-text';
import { hasLettersLeftFrom } from '../text/script';

interface BrowserTranslator {
  translate(text: string): Promise<string>;
}
interface TranslatorOptions {
  sourceLanguage: string;
  targetLanguage: string;
  monitor?(monitor: EventTarget): void;
}
interface TranslatorStatic {
  availability(options: TranslatorOptions): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options: TranslatorOptions): Promise<BrowserTranslator>;
}

/** Codes the app uses that the browser's translator knows under another one. */
const CODES: Record<string, string> = { nb: 'no' };
const code = (language: string) => CODES[language] ?? language;

function browserTranslator(): TranslatorStatic | null {
  const found = (globalThis as { Translator?: TranslatorStatic }).Translator;
  return found && typeof found.create === 'function' ? found : null;
}

export type TranslationSupport =
  /** No translator in this browser, or not for this pair of languages. */
  | 'none'
  /** Usable after the browser has downloaded the language pair; it does so without asking. */
  | 'download'
  | 'ready'
  /** Usable on this device after a download the reader should agree to first. */
  | { kind: 'ask'; downloadMb: number; memoryMb: number };

type BrowserState = 'none' | 'download' | 'ready';

async function browserSupport(from: string, to: string): Promise<BrowserState> {
  const translator = browserTranslator();
  if (!translator || code(from) === code(to)) return 'none';
  try {
    const state = await translator.availability({ sourceLanguage: code(from), targetLanguage: code(to) });
    return state === 'available' ? 'ready' : state === 'unavailable' ? 'none' : 'download';
  } catch {
    return 'none';
  }
}

/** The on-device engine's module, loaded only when models are configured, so the main bundle carries none of it. */
const onDevice = () => import('./bergamot');

export async function translationSupport(from: string, to: string): Promise<TranslationSupport> {
  const browser = await browserSupport(from, to);
  if (browser !== 'none' || !modelBase()) return browser;
  try {
    const info = await (await onDevice()).onDeviceInfo(from, to);
    if (!info) return 'none';
    return info.downloadMb === 0 ? 'ready' : { kind: 'ask', downloadMb: info.downloadMb, memoryMb: info.memoryMb };
  } catch {
    return 'none';
  }
}

/** What is stored on this device for on-device translation: how many files and how many bytes. */
export function translationDataOnDevice(): Promise<StoredData> {
  return storedData();
}

/**
 * Stop on-device translation and delete its stored engine and models, and
 * nothing else (the cache holds only those). Works the same when this build
 * names no model address: the files of an earlier build may still be there.
 */
export async function removeTranslationData(): Promise<void> {
  if (modelBase()) await (await onDevice()).removeOnDeviceData();
  else await removeStored();
}

/** One translator per language pair, kept for the page's life. */
const translators = new Map<string, Promise<BrowserTranslator>>();
/** Sentences already translated, by pair and text, for the page's life: opening the same sentence again translates nothing. */
const translated = new Map<string, string>();
/** The most sentences kept; the one used longest ago goes first. */
const TRANSLATED_MAX = 200;

/** Changes whenever a sentence is translated: read it to re-render with knownTranslation. */
export const translationsVersion = signal(0);

function keep(key: string, result: string): void {
  const fresh = translated.get(key) !== result;
  translated.delete(key);
  translated.set(key, result);
  if (translated.size > TRANSLATED_MAX) translated.delete(translated.keys().next().value!);
  if (fresh) translationsVersion.value++;
}

/** The translation of a text already made on this page, or null; reads translationsVersion. */
export function knownTranslation(text: string, from: string, to: string): string | null {
  void translationsVersion.value;
  return translated.get(`${code(from)}>${code(to)}\n${text}`) ?? null;
}

/** How many translated sentences are kept, for tests. */
export function translatedCount(): number {
  return translated.size;
}

/**
 * Translate a text, by the first route of translationSupport that can.
 * `onProgress` gets the downloaded fraction 0..1 while the browser fetches
 * the language pair, or while the on-device engine's files are fetched.
 * Rejects when no route can translate this pair.
 */
export async function translate(text: string, from: string, to: string, onProgress?: DownloadProgress): Promise<string> {
  const key = `${code(from)}>${code(to)}\n${text}`;
  const known = translated.get(key);
  if (known !== undefined) {
    keep(key, known);
    return known;
  }
  // A caller following a download's progress runs its own, so that it hears the progress.
  if (onProgress) return translateNew(key, text, from, to, onProgress);
  return once(sentencesOnTheirWay, key, () => translateNew(key, text, from, to));
}

/**
 * Translations on their way, by key: a second ask for the same text while the first runs (Sort's next card, made
 * ahead, then shown) waits for that one instead of translating it again behind it.
 */
const sentencesOnTheirWay = new Map<string, Promise<string>>();
const wordsOnTheirWay = new Map<string, Promise<WordTranslation | null>>();

function once<T>(onTheirWay: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
  const running = onTheirWay.get(key);
  if (running) return running;
  const made = make().finally(() => onTheirWay.delete(key));
  onTheirWay.set(key, made);
  return made;
}

async function translateNew(key: string, text: string, from: string, to: string, onProgress?: DownloadProgress): Promise<string> {
  const pair = `${code(from)}>${code(to)}`;
  if ((await browserSupport(from, to)) === 'none') {
    if (!modelBase()) throw new Error('This browser has no translator for this pair');
    const result = await (await onDevice()).translateOnDevice(text, from, to, onProgress);
    keep(key, result);
    return result;
  }
  const api = browserTranslator()!;
  let translator = translators.get(pair);
  if (!translator) {
    translator = api.create({
      sourceLanguage: code(from),
      targetLanguage: code(to),
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => onProgress?.((event as ProgressEvent).loaded));
      },
    });
    translators.set(pair, translator);
    // A failed start is tried again on the next request.
    translator.catch(() => translators.delete(pair));
  }
  const result = await (await translator).translate(await asEngineReadsIt(text, from));
  keep(key, result);
  return result;
}

/** The words each word turned into, by pair, sentence and place of the word, for the page's life (see marked.ts). */
const wordParts = new Map<string, WordTranslation | null>();

/** A word's part of its sentence's translation (marked.ts), and the whole translation it was read from, without tags. */
export interface WordTranslation {
  words: string[];
  sentence: string;
  /** The words as one piece of the translation, as it prints them; null where they stand apart in it (markedRun). */
  run?: string | null;
}

/**
 * The words of the translation that came from one word of the sentence, by the on-device engine's own word alignment
 * (marked.ts): ["damp"] for húmedo, [] for a word that turned into no word of its own (的), with the translation they
 * were read from. Null where this route
 * cannot say: the browser's own translator keeps no alignment. Downloads nothing: call it once translationSupport is
 * 'ready'.
 */
export function translateWord(before: string, word: string, after: string, from: string, to: string): Promise<WordTranslation | null> {
  return translateMarked(markedSentence(before, word, after), from, to);
}

/** As translateWord, for words that may stand apart in the sentence: the own words of a grammar pattern. */
export function translatePieces(pieces: readonly SentencePiece[], from: string, to: string): Promise<WordTranslation | null> {
  return translateMarked(markedPieces(pieces), from, to);
}

/** The key a marked sentence's translation is kept under. */
const markedKey = (marked: string, from: string, to: string) => `${code(from)}>${code(to)}\n${marked}`;

async function translateMarked(marked: string, from: string, to: string): Promise<WordTranslation | null> {
  const key = markedKey(marked, from, to);
  if (wordParts.has(key)) return wordParts.get(key)!;
  return once(wordsOnTheirWay, key, () => translateMarkedNew(key, marked, from, to));
}

async function translateMarkedNew(key: string, marked: string, from: string, to: string): Promise<WordTranslation | null> {
  if (!modelBase() || (await browserSupport(from, to)) !== 'none') return null;
  const html = await (await onDevice()).translateOnDevice(marked, from, to, undefined, true);
  const words = markedWords(html);
  // A word the engine left as it was says nothing of what it means: 沾了 inside its sentence came out as 沾了.
  const found = words === null || hasLettersLeftFrom(from, words.join(' '), to) ? null : { words, sentence: withoutTags(html), run: markedRun(html) };
  wordParts.set(key, found);
  if (wordParts.size > TRANSLATED_MAX) wordParts.delete(wordParts.keys().next().value!);
  translationsVersion.value++;
  return found;
}

/** The words one word turned into, when translateWord already found them on this page; undefined until then. Reads translationsVersion. */
export function knownWordTranslation(before: string, word: string, after: string, from: string, to: string): WordTranslation | null | undefined {
  void translationsVersion.value;
  return wordParts.get(markedKey(markedSentence(before, word, after), from, to));
}

/** The words translatePieces found on this page, as knownWordTranslation. */
export function knownPiecesTranslation(pieces: readonly SentencePiece[], from: string, to: string): WordTranslation | null | undefined {
  void translationsVersion.value;
  return wordParts.get(markedKey(markedPieces(pieces), from, to));
}

/** Stop a download of on-device translation files that has not started to arrive; the next translation starts it again. */
export async function stopTranslationDownload(): Promise<void> {
  if (modelBase()) (await onDevice()).stopOnDevice();
}

/** A page that shows the text translated, for browsers without a translator of their own. */
export function translationLink(text: string, from: string, to: string): string {
  const query = new URLSearchParams({ sl: code(from), tl: code(to), text, op: 'translate' });
  return `https://translate.google.com/?${query}`;
}

/** The language to translate into: the device's, or English when the book is in the device's language. */
export function targetLanguage(bookLanguage: string): string {
  const device = (typeof navigator === 'undefined' ? 'en' : navigator.language).toLowerCase().split('-')[0] || 'en';
  const own = device === 'no' || device === 'nn' ? 'nb' : device;
  return own === bookLanguage ? 'en' : own;
}
