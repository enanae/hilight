/**
 * The Chinese language pack: lindera with CC-CEDICT, running in a worker
 * (cedict.worker.ts) so that starting it never freezes the page, the same way
 * as the Korean and Japanese packs. The worker finds where each text's words
 * are (chinese-places.ts); the page makes the words from that (chinese.ts),
 * because they follow the reader's settings, and makes them again when those
 * change (remake).
 */
import wasmUrl from 'lindera-wasm-cc-cedict-web/lindera_wasm_bg.wasm?url';
import type { CedictBookMessage, CedictBuildRequest } from './cedict.worker';
import { placedTokens } from './chinese';
import { SharedPieces } from './chinese-shared-pieces';
import { download } from './download';
import { hanziTable, type HanziTable } from './hanzi-entries';
import { analyserBookText, analyserRefined, type LoadedAnalyser } from './index';
import { KeptSplits } from './kept-splits';
import type { Placed } from './lindera';
import { ownBuffer, PreparedAnalyser, readyForBook, SleepingWorker, startAnalyserWorker, type PiecesBackend, type Segment, type StartedWorker } from './prepared';

/** Raise when what chinese-places.ts finds changes, so that splits kept on the device from before are not used. */
const CEDICT_PLACES_VERSION = 1;
const VERSION = `cedict-${CEDICT_PLACES_VERSION}`;
/** Of the progress bar: the download, then starting the worker; the rest is splitting the shown book. */
const SHARES = { downloaded: 0.8, started: 0.9 };

let wordSegmenter: Intl.Segmenter | null = null;

/** The browser's guess at a Chinese text's words, used until the worker has split it. */
function browserWords(text: string): Segment[] {
  wordSegmenter ??= new Intl.Segmenter('zh', { granularity: 'word' });
  return [...wordSegmenter.segment(text)].map(({ index, segment }) => ({ index, segment }));
}

/** Chinese words from lindera with CC-CEDICT running in a worker; see PreparedAnalyser. */
export class PreparedChinese extends PreparedAnalyser<Placed> {
  constructor(backend: PiecesBackend<Placed>, refined: (texts: readonly string[]) => void, table: HanziTable | undefined) {
    const entries = new SharedPieces();
    super(backend, refined, {
      name: 'CC-CEDICT',
      version: VERSION,
      tokens: (text, placed) => placedTokens(text, placed, table),
      segments: browserWords,
      remakeable: true,
      share: (placed) => entries.share(placed),
    });
  }
}

/**
 * Download lindera with CC-CEDICT, build it in a worker, split the shown book
 * there, and return the analyser; progress covers all three steps. The
 * worker ends when unused and starts again when needed (SleepingWorker).
 */
export async function loadChinese(onProgress: (fraction: number) => void, givenUp?: AbortSignal): Promise<LoadedAnalyser> {
  const tablePromise = hanziTable();
  /** The book's texts, whose names the worker finds: read only when it starts, which a book kept whole does not need. */
  let bookTexts: string[] | null = null;
  let running: Worker | null = null;
  const start = async (progress: (fraction: number) => void = () => {}): Promise<StartedWorker<Placed>> => {
    const [wasm, shown] = await Promise.all([download(wasmUrl, progress), bookTexts ?? analyserBookText.blocks().catch(() => [])]);
    // Another book may have been shown meanwhile (prepare).
    bookTexts ??= shown;
    const worker = new Worker(new URL('./cedict.worker.ts', import.meta.url), { type: 'module' });
    running = worker;
    const message: CedictBuildRequest = { type: 'build', wasm: ownBuffer(wasm), texts: bookTexts };
    return { worker, backend: await startAnalyserWorker<Placed>(worker, { message, transfer: [message.wasm] }, 'CC-CEDICT') };
  };
  const worker = new SleepingWorker(start);
  worker.what = { kind: 'pack', language: 'zh' };
  const analyser = new PreparedChinese(worker, (texts) => analyserRefined.notify('zh', texts), await tablePromise);
  const kept = new KeptSplits<Placed>('zh', VERSION);
  const loaded = await readyForBook(analyser, worker, kept, SHARES, onProgress, givenUp);
  return {
    ...loaded,
    // The names of each book shown after the first (chinese-names.ts); a worker started later is given them at its start.
    prepare: async (texts, signal) => {
      bookTexts = texts;
      running?.postMessage({ type: 'book', texts } satisfies CedictBookMessage);
      await loaded.prepare?.(texts, signal);
    },
    openNamed: async (name) => {
      const opened = (await loaded.openNamed?.(name)) ?? false;
      if (opened) {
        // Its names are found when the worker next starts, which a book kept whole hardly ever needs.
        bookTexts = null;
        worker.sleepNow();
      }
      return opened;
    },
    remake: () => analyser.remake(),
  };
}
