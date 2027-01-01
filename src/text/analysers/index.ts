/**
 * The morphological analysers the app can download, one per language, and
 * their loading. Each adapter lives in its own module, imported only when its
 * analyser is loaded, so the main bundle carries just this table. Adding a
 * language takes one entry here and one adapter file.
 */
import { setAnalyser, type Analyser } from '../tokenizer';
import type { ExpectedFile } from '../../downloads/fetch-checked';
import { arePackFilesStored, packFiles, storedPackBytes } from './download';
import { removeKeptSplits } from './kept-splits';
import { StoodStillError } from '../../while-it-moves';
import type { BookSplitter } from './split-ahead';
// Only the address and size of each file are imported here; the file itself is fetched by its adapter.
import { KIWI_DOWNLOAD_SHARE, kiwiFiles } from './kiwi-urls';
import { CEDICT_WASM, IPADIC_WASM } from './lindera-urls';
import { SUDACHI_DOWNLOAD_SHARE, sudachiFiles } from './sudachi-urls';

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
  /** the share of its load progress that is the download (the rest is starting it and splitting the book); 1 when absent */
  downloadShare?: number;
  /**
   * The pack splits books in a worker and keeps the splits on the device (kept-splits.ts): a kept book opens without
   * the worker, so the pack is loaded even in the visit after HiLight closed unexpectedly (crash-guard.ts).
   */
  keepsSplits?: true;
}

/** What an adapter's loader returns: the analyser, and how to free what it holds. */
export interface LoadedAnalyser {
  analyser: Analyser;
  release(): void;
  /** For an analyser that splits ahead of time (Kiwi): split these texts, such as a newly opened book's, before they are asked for. `signal`: the book was closed; what is split by then is kept. */
  prepare?(texts: string[], signal?: AbortSignal): Promise<void>;
  /** For such an analyser: split words that are not text of a book (saved words), while the book shown stays the one whose splits are kept. */
  prepareWords?(words: string[]): Promise<void>;
  /** For an analyser whose words follow a setting (Chinese: the script, how readings are written): make them again. */
  remake?(): void;
  /** For an analyser that keeps its splits: whether it holds the whole book of this name, with nothing left to split. */
  holdsWhole?(name: string): boolean;
  /** For the same: use the book kept whole under this name from now on, without its text; false when none is. */
  openNamed?(name: string): Promise<boolean>;
}

/**
 * The text of the book shown, block by block, for an analyser that splits a
 * book ahead of time (Kiwi) to split it while it starts (set by app/actions.ts).
 */
export const analyserBookText = {
  blocks: (): Promise<string[]> => Promise.resolve([]),
  /** Whether any of these texts is a block of the book shown, as far as the book has been read (set by app/actions.ts). */
  holdsAny: (_texts: readonly string[]): boolean => true,
  /**
   * What the book shown now is called where its splits are kept (KeptBook.keptWholeAs), asked for later too: a book
   * just opened gets its name once it is on the shelf. Null: it has none yet, or another book is shown by then.
   */
  naming: (): (() => string | null) => () => null,
};

/** Told when an analyser that answers later (Kiwi) has refined words it gave the page before (set by app/analysers.ts). */
export const analyserRefined = { notify: (_language: string, _texts?: readonly string[]): void => {} };

/** Have the language's analyser, if in use and able to, split these texts ahead of time. */
export async function prepareAnalyser(language: string, texts: string[], signal?: AbortSignal): Promise<void> {
  await loaded.get(language)?.prepare?.(texts, signal);
}

/** Whether the language's analyser, if in use, holds the whole book shown: there is nothing to prepare for it. */
export function analyserHoldsShownBook(language: string): boolean {
  const name = analyserBookText.naming()();
  return name !== null && (loaded.get(language)?.holdsWhole?.(name) ?? false);
}

/** The same for words that are not text of a book, such as saved words. */
export async function prepareAnalyserWords(language: string, words: string[]): Promise<void> {
  await loaded.get(language)?.prepareWords?.(words);
}

/** Have the language's analyser, if in use, take up the book kept whole under this name, before its page is drawn. */
export async function analyserOpensKeptBook(language: string, name: string): Promise<void> {
  await loaded.get(language)?.openNamed?.(name);
}

interface Entry {
  info: AnalyserInfo;
  /** The pack for splitting a very long book before it is shown (split-ahead.ts), where that is worth it. */
  splitter?(): Promise<BookSplitter<unknown>>;
  /** the files the adapter downloads */
  files: readonly ExpectedFile[];
  load(onProgress: (fraction: number) => void, givenUp: AbortSignal): Promise<LoadedAnalyser>;
}

const KOREAN_KIWI: Entry = {
  files: kiwiFiles(),
  info: {
    language: 'ko',
    name: 'Korean',
    // Model 0.21.0 (KNLM, 14 Dec) and the WebAssembly file: 46.9 MB, and about 370 MB of memory (kiwi-files.json). The
    // page said "about 103 MB" and 750 MB for the bigger model it no longer downloads (found 17 Dec).
    sizeMb: 46.9,
    memoryMb: 370,
    credit: 'Kiwi, the Korean Intelligent Word Identifier, with its model (Minchul Lee, Apache licence 2.0)',
    downloadShare: KIWI_DOWNLOAD_SHARE,
    keepsSplits: true,
    benefit:
      'Without this, HiLight keeps particles and endings attached to each word. With it, HiLight separates them, so it counts each word once and looks it up by its dictionary form.',
  },
  load: async (onProgress, givenUp) => (await import('./korean-kiwi')).loadKiwi(onProgress, givenUp),
  splitter: async () => (await import('./korean-kiwi')).kiwiSplitter() as BookSplitter<unknown>,
};

/**
 * The two Japanese analysers the reader can pick between in Settings:
 * lindera with IPADIC, smaller (the default), or Sudachi with SudachiDict,
 * larger and more accurate. Checked on the Japanese starter book and ten
 * modern children's stories (December 2026): in a sample of the places where
 * they differ, Sudachi with this app's rules was right about twice as often
 * as IPADIC, at four times the download and several times the memory.
 */
export type JapaneseWordData = 'ipadic' | 'sudachi';

const JAPANESE_BENEFIT =
  'Without this, HiLight uses your browser’s simpler word splitting, which often cuts verbs and adjectives into pieces. With it, HiLight keeps each verb and adjective whole and looks it up by its dictionary form.';

const JAPANESE_SMALL: Entry = {
  files: [IPADIC_WASM],
  info: {
    language: 'ja',
    name: 'Japanese',
    sizeMb: 17.8,
    memoryMb: 115,
    credit: 'IPADIC dictionary (Nara Institute of Science and Technology, IPADIC licence), via lindera (MIT licence)',
    keepsSplits: true,
    benefit: JAPANESE_BENEFIT,
  },
  load: async (onProgress, givenUp) => (await import('./japanese-ipadic')).loadJapanese(onProgress, givenUp),
};

const JAPANESE_SUDACHI: Entry = {
  files: sudachiFiles(),
  info: {
    language: 'ja',
    name: 'Japanese',
    sizeMb: 77.7,
    memoryMb: 700,
    credit:
      'Sudachi and SudachiDict (Works Applications, Apache licence 2.0; SudachiDict is built from UniDic, BSD licence, and NEologd, Apache licence 2.0), via sudachi-wasm333 (Apache licence 2.0)',
    downloadShare: SUDACHI_DOWNLOAD_SHARE,
    keepsSplits: true,
    benefit: JAPANESE_BENEFIT,
  },
  load: async (onProgress, givenUp) => (await import('./japanese-sudachi')).loadSudachi(onProgress, givenUp),
};

const JAPANESE: Record<JapaneseWordData, Entry> = { ipadic: JAPANESE_SMALL, sudachi: JAPANESE_SUDACHI };

/** The languages whose reader picks between two language packs in Settings, and the pick for each. */
export interface LanguagePackChoices {
  ja: JapaneseWordData;
}
export type ChoiceLanguage = keyof LanguagePackChoices;

const CHOICES: { [L in ChoiceLanguage]: Record<LanguagePackChoices[L], Entry> } = { ja: JAPANESE };
const picked: LanguagePackChoices = { ja: 'ipadic' };

const isChoiceLanguage = (language: string): language is ChoiceLanguage => language in CHOICES;

/** Which language pack loadAnalyser(language) and the other functions here mean from now on (see app/analysers.ts). */
export function setLanguagePack<L extends ChoiceLanguage>(language: L, kind: LanguagePackChoices[L]): void {
  picked[language] = kind;
}

/** The size in MB of a language pack's download, for the choice in Settings. */
export function languagePackSizeMb<L extends ChoiceLanguage>(language: L, kind: LanguagePackChoices[L]): number {
  return CHOICES[language][kind].info.sizeMb;
}

/** About how much memory the pack uses while the reader reads, in MB. */
export function languagePackMemoryMb<L extends ChoiceLanguage>(language: L, kind: LanguagePackChoices[L]): number {
  return CHOICES[language][kind].info.memoryMb;
}

/** Every analyser the app can use, both of each choice included, for the credits. */
export function allAnalysers(): AnalyserInfo[] {
  return [JAPANESE_SMALL.info, JAPANESE_SUDACHI.info, KOREAN_KIWI.info, ENTRIES.get('zh')!.info];
}

/** The language's analyser entry; for a language with a choice, the one the reader picked. */
function entryOf(language: string): Entry | undefined {
  if (!isChoiceLanguage(language)) return ENTRIES.get(language);
  const packs: Record<string, Entry> = CHOICES[language];
  return packs[picked[language]];
}

/** The analysers of the other languages, one each. */
const ENTRIES = new Map<string, Entry>([
  ['ko', KOREAN_KIWI],
  [
    'zh',
    {
      files: [CEDICT_WASM],
      info: {
        language: 'zh',
        name: 'Chinese',
        sizeMb: 12.4,
        memoryMb: 75,
        credit: 'CC-CEDICT dictionary (MDBG, CC BY-SA 4.0), via lindera (MIT licence)',
        keepsSplits: true,
        benefit:
          'Without this, HiLight uses your browser’s simpler word splitting, which often gets Chinese words wrong. With it, HiLight finds words of several characters correctly and shows their pinyin and a short definition right away, even offline.',
      },
      load: async (onProgress, givenUp) => (await import('./chinese-pack')).loadChinese(onProgress, givenUp),
    },
  ],
]);

const loaded = new Map<string, LoadedAnalyser>();
const loading = new Map<string, { promise: Promise<void>; listeners: Set<(fraction: number) => void>; giveUp(): void }>();
/** The analysers that finished loading at some point in this page's life: language, and for Japanese which of the two. */
const started = new Set<string>();
const startedKey = (language: string) => (isChoiceLanguage(language) ? `${language}-${picked[language]}` : language);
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
  return entryOf(language)?.info ?? null;
}

/** The language's pack for splitting a very long book before it opens, or null when it has none. */
export async function bookSplitterFor(language: string): Promise<BookSplitter<unknown> | null> {
  return (await entryOf(language)?.splitter?.()) ?? null;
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
  return started.has(startedKey(language));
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
  const entry = entryOf(language);
  if (!entry) return Promise.reject(new Error(`No analyser for language "${language}"`));
  const key = startedKey(language);

  const listeners = new Set<(fraction: number) => void>(onProgress ? [onProgress] : []);
  const begin = performance.now();
  // Asked before loading starts and not awaited until it is done, so it delays nothing.
  const wasStored = arePackFilesStored(entry.files);
  let downloadedAt: number | null = null;
  const givenUp = new AbortController();
  const promise = entry
    .load((fraction) => {
      if (fraction >= 1 && downloadedAt === null) downloadedAt = performance.now();
      listeners.forEach((listener) => listener(fraction));
    }, givenUp.signal)
    .catch(async (error: unknown) => {
      // Files stored on the device that would not start may be damaged: they are downloaded again next time, instead
      // of failing the same way at every start (crash red team, 21 Dec 2026). Not after a pack that only stopped
      // answering, or was unloaded meanwhile: without a connection the reader would lose it.
      if (!(error instanceof StoodStillError) && !givenUp.signal.aborted && (await wasStored)) await packFiles.remove(urlsOf(entry));
      throw error;
    })
    .then(async (result) => {
      const end = performance.now();
      // Settled long ago; awaited before the checks so nothing can change between them and the registration.
      const cached = await wasStored;
      // The WASM has started and keeps its memory even when the load was cancelled meanwhile.
      started.add(key);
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
  loading.set(language, { promise, listeners, giveUp: () => givenUp.abort() });
  return promise;
}

/** Make the words of the language's analyser again, after a setting they follow changed (see LoadedAnalyser.remake). */
export function remakeWords(language: string): void {
  loaded.get(language)?.remake?.();
}

/** Stop using the language's analyser and release it; one still loading stops downloading, so that the next load starts afresh. */
export function unloadAnalyser(language: string): void {
  // One still loading is ended at once: a worker that had stopped answering kept its turn, and the next load waited for it.
  const entry = entryOf(language);
  const pending = loading.get(language);
  if (pending) {
    loading.delete(language);
    if (entry) packFiles.stop(urlsOf(entry));
    pending.giveUp();
  }
  const current = loaded.get(language);
  if (!current) return;
  loaded.delete(language);
  setAnalyser(language, null);
  current.release();
}

/**
 * Another analyser that has started in this page, other than `language`'s,
 * or null: another language's, or for Japanese the one not picked now. Its
 * WebAssembly memory stays until a reload (see analyserWasStarted), so
 * starting `language`'s too would hold both.
 */
export function otherAnalyserHeld(language: string): string | null {
  const key = startedKey(language);
  const other = [...started].find((held) => held !== key);
  return other === undefined ? null : other.split('-')[0]!;
}

const urlsOf = (entry: Entry): string[] => entry.files.map((file) => file.url);

/** Whether the language's analyser files are all stored on this device. */
export async function isAnalyserDownloaded(language: string): Promise<boolean> {
  const entry = entryOf(language);
  return entry ? arePackFilesStored(entry.files) : false;
}

/** The bytes of the language's analyser files on this device, whether they are all there or not. */
export async function analyserBytesStored(language: string): Promise<number> {
  const entry = entryOf(language);
  return entry ? storedPackBytes(entry.files) : 0;
}

/** Unload the language's analyser and delete its stored files. */
export async function removeAnalyserData(language: string): Promise<void> {
  const entry = entryOf(language);
  if (!entry) return;
  unloadAnalyser(language);
  await Promise.all([packFiles.remove(urlsOf(entry)), removeKeptSplits(language)]);
}

/** Delete the stored files of the language's packs the reader did not pick, if any. */
export async function removeOtherLanguagePacks(language: ChoiceLanguage): Promise<void> {
  const packs: Record<string, Entry> = CHOICES[language];
  const others = Object.entries(packs).filter(([kind]) => kind !== picked[language]);
  await packFiles.remove(others.flatMap(([, entry]) => urlsOf(entry)));
}

// Files stored for an older version of the app are no use to this one; the files of every pack of a choice are kept.
void packFiles.pruneStored([...ENTRIES.values(), ...Object.values(JAPANESE)].flatMap(urlsOf));
