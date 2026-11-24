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
        credit: 'IPADIC dictionary (Nara Institute of Science and Technology, IPADIC licence), via lindera (MIT licence)',
        benefit: 'With it, verbs and adjectives are recognised as whole words and looked up by their dictionary form.',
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
        credit: 'mecab-ko-dic dictionary (Yongwoon Lee and Yungho Yu, Apache licence 2.0), via lindera (MIT licence)',
        benefit: 'With it, a word and the particles or endings attached to it count as one word, looked up by its dictionary form.',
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
        credit: 'CC-CEDICT dictionary (MDBG, CC BY-SA 4.0), via lindera (MIT licence)',
        benefit: 'With it, words are split by a Chinese dictionary, and pinyin and a short definition appear at once, without a network request.',
      },
      load: async (onProgress) => (await import('./chinese')).loadChinese(onProgress),
    },
  ],
]);

const loaded = new Map<string, LoadedAnalyser>();
const loading = new Map<string, { promise: Promise<void>; listeners: Set<(fraction: number) => void> }>();

/** The analyser available for a language, or null. */
export function analyserFor(language: string): AnalyserInfo | null {
  return ENTRIES.get(language)?.info ?? null;
}

export function isAnalyserLoaded(language: string): boolean {
  return loaded.has(language);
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
  const promise = entry
    .load((fraction) => listeners.forEach((listener) => listener(fraction)))
    .then((result) => {
      if (loading.get(language)?.promise !== promise) {
        result.release();
        throw new Error(`The ${entry.info.name} analyser was unloaded while loading`);
      }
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
