/**
 * The IPADIC Japanese language pack, the smaller of the two (see index.ts):
 * lindera with IPADIC, its words made by japanese.ts, running in a worker
 * (ipadic.worker.ts) so that starting it never freezes the page.
 */
import type { Token } from '../tokenizer';
import { readPackFiles } from './download';
import { IPADIC_WASM } from './lindera-urls';
import { analyserRefined, type LoadedAnalyser } from './index';
import type { IpadicBuildRequest } from './ipadic.worker';
import { otherReadingOf } from './japanese-both-readings';
import { readBesideOtherPack } from './japanese-marked-words';
import { IPADIC_SPLITS, SUDACHI_SPLITS } from './japanese-split-versions';
import type { SudachiPiece } from './japanese-sudachi-words';
import { KeptSplits, type ReadPart } from './kept-splits';
import { ownBuffer, PreparedAnalyser, readyForBook, SleepingWorker, startAnalyserWorker, type PiecesBackend, type Segment, type StartedWorker } from './prepared';

/** Of the progress bar: the download, then starting the worker; the rest is splitting the shown book. */
const SHARES = { downloaded: 0.8, started: 0.9 };

let wordSegmenter: Intl.Segmenter | null = null;

/** The browser's guess at a Japanese text's words, used until the worker has split it. */
function browserWords(text: string): Segment[] {
  wordSegmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  return [...wordSegmenter.segment(text)].map(({ index, segment }) => ({ index, segment }));
}

/** Japanese words from lindera with IPADIC running in a worker; see PreparedAnalyser. */
export class PreparedIpadic extends PreparedAnalyser<Token> {
  constructor(backend: PiecesBackend<Token>, refined: (texts: readonly string[]) => void) {
    // The worker sends the words themselves (ipadic.worker.ts).
    super(backend, refined, { name: 'IPADIC', version: IPADIC_SPLITS, tokens: (_text, words) => words.map((word) => ({ ...word })), segments: browserWords });
  }
}

/** Start the worker, hand it the file, and resolve once lindera is built there. */
async function startWorker(wasm: Uint8Array): Promise<StartedWorker<Token>> {
  const worker = new Worker(new URL('./ipadic.worker.ts', import.meta.url), { type: 'module' });
  const message: IpadicBuildRequest = { type: 'build', wasm: ownBuffer(wasm) };
  return { worker, backend: await startAnalyserWorker<Token>(worker, { message, transfer: [message.wasm] }, 'IPADIC') };
}

/**
 * Download lindera with IPADIC, build it in a worker, split the shown book
 * there, and return the analyser; progress covers all three steps. The
 * worker ends when unused and starts again when needed (SleepingWorker).
 */
export async function loadJapanese(onProgress: (fraction: number) => void, givenUp?: AbortSignal): Promise<LoadedAnalyser> {
  const start = async (progress: (fraction: number) => void = () => {}) => {
    const [wasm] = await readPackFiles([IPADIC_WASM], progress);
    return startWorker(wasm!);
  };
  const worker = new SleepingWorker(start);
  worker.what = { kind: 'pack', language: 'ja' };
  const analyser = new PreparedIpadic(worker, (texts) => analyserRefined.notify('ja', texts));
  const besideSudachi = async (parts: ReadPart<SudachiPiece>[]) =>
    readBesideOtherPack(parts.length > 0 ? otherReadingOf(parts, (await import('./japanese-sudachi-words')).sudachiTokens) : null, SUDACHI_SPLITS);
  const kept = new KeptSplits<Token, SudachiPiece>('ja', IPADIC_SPLITS, undefined, { version: SUDACHI_SPLITS, use: besideSudachi });
  return readyForBook(analyser, worker, kept, SHARES, onProgress, givenUp);
}
