/**
 * The morphological analysers the app can download, one per language, and
 * their loading. Each adapter lives in its own module, imported only when its
 * analyser is loaded, so the main bundle carries just this table. Adding a
 * language takes one entry here and one adapter file.
 */
import { setAnalyser, type Analyser } from '../tokenizer';
import { isDownloaded, pruneDownloads, removeDownload } from './download';
// Only the URL of each file is imported here; the file itself is fetched by its adapter.
import japaneseUrl from 'lindera-wasm-ipadic-web/lindera_wasm_bg.wasm?url';
import koreanUrl from 'lindera-wasm-ko-dic-web/lindera_wasm_bg.wasm?url';
import chineseUrl from 'lindera-wasm-cc-cedict-web/lindera_wasm_bg.wasm?url';

export interface AnalyserInfo {
  language: string;
  /** shown to the reader, e.g. "Japanese" */
  name: string;
  /** size of the download in MB, one decimal */
  sizeMb: number;
  /** memory the analyser holds while in use, in MB, rounded; measured by starting it in Node (2026-11) */
  memoryMb: number;
  /** dictionary name and licence, for the credits */
  credit: string;
  /** one sentence for the reader on what the analyser changes, shown when asking whether to download it */
  benefit: string;
}

/** What an adapter's loader returns: the analyser, and how to free what it holds. */
export interface LoadedAnalyser {
  analyser: Analyser;
  release(): void;
}

interface Entry {
  info: AnalyserInfo;
  /** where the adapter downloads its dictionary file from */
  url: string;
  load(onProgress: (fraction: number) => void): Promise<LoadedAnalyser>;
}

const ENTRIES = new Map<string, Entry>([
  [
    'ja',
    {
      url: japaneseUrl,
      info: {
        language: 'ja',
        name: 'Japanese',
        sizeMb: 17.8,
        memoryMb: 115,
        credit: 'IPADIC dictionary (Nara Institute of Science and Technology, IPADIC licence), via lindera (MIT licence)',
        benefit:
          'Without this, Japanese text is split character by character. With it, conjugated verbs and adjectives are grouped into whole words and looked up by their base dictionary form.',
      },
      load: async (onProgress) => (await import('./japanese')).loadJapanese(onProgress),
    },
  ],
  [
    'ko',
    {
      url: koreanUrl,
      info: {
        language: 'ko',
        name: 'Korean',
        sizeMb: 37.6,
        memoryMb: 300,
        credit: 'mecab-ko-dic dictionary (Yongwoon Lee and Yungho Yu, Apache licence 2.0), via lindera (MIT licence)',
        benefit:
          'Without this, words stay glued to their grammar endings. With it, particles and endings are separated so each word is counted and looked up by its base dictionary form.',
      },
      load: async (onProgress) => (await import('./korean')).loadKorean(onProgress),
    },
  ],
  [
    'zh',
    {
      url: chineseUrl,
      info: {
        language: 'zh',
        name: 'Chinese',
        sizeMb: 12.4,
        memoryMb: 75,
        credit: 'CC-CEDICT dictionary (MDBG, CC BY-SA 4.0), via lindera (MIT licence)',
        benefit:
          'Without this, Chinese text is split character by character. With it, multi-character words are grouped properly, and pinyin plus a short definition appear immediately—even offline.',
      },
      load: async (onProgress) => (await import('./chinese')).loadChinese(onProgress),
    },
  ],
]);

const loaded = new Map<string, LoadedAnalyser>();
const loading = new Map<string, { promise: Promise<void>; listeners: Set<(fraction: number) => void> }>();
/** Languages whose analyser finished loading at some point in this page's life. */
const started = new Set<string>();
const timings = new Map<string, AnalyserTimings>();

export interface AnalyserTimings {
  /** ms from the call until the file was in memory */
  downloadMs: number;
  /** ms from then until the WASM was compiled and the dictionary ready */
  startMs: number;
  /** whether the file was already on this device before loading */
  cached: boolean;
}

/** The analyser available for a language, or null. */
export function analyserFor(language: string): AnalyserInfo | null {
  return ENTRIES.get(language)?.info ?? null;
}

export function isAnalyserLoaded(language: string): boolean {
  return loaded.has(language);
}

/**
 * Whether the language's analyser has finished loading at any point in this
 * page's life. Stays true after unloading: the page cannot free the WASM
 * memory, only a reload does.
 */
export function analyserWasStarted(language: string): boolean {
  return started.has(language);
}

/** How long the last successful load of the language's analyser took in this page, or null. */
export function analyserTimings(language: string): AnalyserTimings | null {
  return timings.get(language) ?? null;
}

/**
 * Download and start the language's analyser and register it with the
 * tokenizer. Resolves when it is in use. Rejects when the download or
 * start-up fails (nothing is registered then), and when unloadAnalyser is
 * called before loading finished. Calling it again while loading returns the
 * same promise; calling it when loaded resolves at once. `onProgress` gets
 * the downloaded fraction 0..1.
 */
export function loadAnalyser(language: string, onProgress?: (fraction: number) => void): Promise<void> {
  if (loaded.has(language)) return Promise.resolve();
  const pending = loading.get(language);
  if (pending) {
    if (onProgress) pending.listeners.add(onProgress);
    return pending.promise;
  }
  const entry = ENTRIES.get(language);
  if (!entry) return Promise.reject(new Error(`No analyser for language "${language}"`));

  const listeners = new Set<(fraction: number) => void>(onProgress ? [onProgress] : []);
  const begin = performance.now();
  // Asked before loading starts and not awaited until it is done, so it delays nothing.
  const wasStored = isDownloaded(entry.url);
  let downloadedAt: number | null = null;
  const promise = entry
    .load((fraction) => {
      if (fraction >= 1 && downloadedAt === null) downloadedAt = performance.now();
      listeners.forEach((listener) => listener(fraction));
    })
    .then(async (result) => {
      const end = performance.now();
      // Settled long ago; awaited before the checks so nothing can change between them and the registration.
      const cached = await wasStored;
      // The WASM has started and keeps its memory even when the load was cancelled meanwhile.
      started.add(language);
      if (loading.get(language)?.promise !== promise) {
        result.release();
        throw new Error(`The ${entry.info.name} analyser was unloaded while loading`);
      }
      const split = downloadedAt ?? end;
      timings.set(language, { downloadMs: split - begin, startMs: end - split, cached });
      loaded.set(language, result);
      setAnalyser(language, result.analyser);
    })
    .finally(() => {
      if (loading.get(language)?.promise === promise) loading.delete(language);
    });
  loading.set(language, { promise, listeners });
  return promise;
}

/** Stop using the language's analyser and release it. */
export function unloadAnalyser(language: string): void {
  loading.delete(language);
  const current = loaded.get(language);
  if (!current) return;
  loaded.delete(language);
  setAnalyser(language, null);
  current.release();
}

/**
 * Another language whose analyser has started in this page, other than
 * `language`, or null. Its WebAssembly memory stays until a reload (see
 * analyserWasStarted), so starting `language`'s too would hold both.
 */
export function otherAnalyserHeld(language: string): string | null {
  return [...started].find((other) => other !== language) ?? null;
}

/** Whether the language's analyser file is stored on this device. */
export async function isAnalyserDownloaded(language: string): Promise<boolean> {
  const entry = ENTRIES.get(language);
  return entry ? isDownloaded(entry.url) : false;
}

/** Unload the language's analyser and delete its stored file. */
export async function removeAnalyserData(language: string): Promise<void> {
  const entry = ENTRIES.get(language);
  if (!entry) return;
  unloadAnalyser(language);
  await removeDownload(entry.url);
}

// Files stored for an older version of the app are no use to this one.
void pruneDownloads([...ENTRIES.values()].map((entry) => entry.url));
