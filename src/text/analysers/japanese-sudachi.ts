/**
 * The Sudachi Japanese language pack, the larger and more accurate of the
 * two (see index.ts): Sudachi with SudachiDict's core dictionary, running in
 * a worker (sudachi.worker.ts), its words made by japanese-sudachi-words.ts.
 */
import { readPackFiles } from './download';
import { analyserRefined, type LoadedAnalyser } from './index';
import { otherReadingOf } from './japanese-both-readings';
import { readBesideOtherPack } from './japanese-marked-words';
import { IPADIC_SPLITS, SUDACHI_SPLITS } from './japanese-split-versions';
import { sudachiTokens, type SudachiPiece } from './japanese-sudachi-words';
import { KeptSplits, type ReadPart } from './kept-splits';
import { ownBuffer, PreparedAnalyser, readyForBook, SleepingWorker, startAnalyserWorker, type PiecesBackend, type Segment, type StartedWorker } from './prepared';
import type { Token } from '../tokenizer';
import { SUDACHI_DOWNLOAD_SHARE, sudachiFiles } from './sudachi-urls';
import type { SudachiBuildRequest } from './sudachi.worker';

const START_SHARE = 0.1;

let wordSegmenter: Intl.Segmenter | null = null;

/** The browser's guess at a Japanese text's words, used until Sudachi has split it. */
function browserWords(text: string): Segment[] {
  wordSegmenter ??= new Intl.Segmenter('ja', { granularity: 'word' });
  return [...wordSegmenter.segment(text)].map(({ index, segment }) => ({ index, segment }));
}

/** Japanese words from Sudachi running in a worker; see PreparedAnalyser. */
export class PreparedSudachi extends PreparedAnalyser<SudachiPiece> {
  constructor(backend: PiecesBackend<SudachiPiece>, refined: (texts: readonly string[]) => void) {
    super(backend, refined, { name: 'Sudachi', version: SUDACHI_SPLITS, tokens: sudachiTokens, segments: browserWords });
  }
}

/** Start the worker, hand it the files, and resolve once Sudachi is built there. */
async function startWorker(wasm: Uint8Array, dictionary: Uint8Array): Promise<StartedWorker<SudachiPiece>> {
  const worker = new Worker(new URL('./sudachi.worker.ts', import.meta.url), { type: 'module' });
  const message: SudachiBuildRequest = { type: 'build', wasm: ownBuffer(wasm), dictionary: ownBuffer(dictionary) };
  return { worker, backend: await startAnalyserWorker<SudachiPiece>(worker, { message, transfer: [message.wasm, message.dictionary] }, 'Sudachi') };
}

/**
 * Download Sudachi and its dictionary, build it in a worker, split the shown
 * book there, and return the analyser; progress covers all three steps. The
 * worker ends when unused and starts again when needed (SleepingWorker).
 */
export async function loadSudachi(onProgress: (fraction: number) => void, givenUp?: AbortSignal): Promise<LoadedAnalyser> {
  const start = async (progress: (fraction: number) => void = () => {}) => {
    const [wasm, dictionary] = await readPackFiles(sudachiFiles(), progress);
    return startWorker(wasm!, dictionary!);
  };
  const worker = new SleepingWorker(start);
  worker.what = { kind: 'pack', language: 'ja' };
  const analyser = new PreparedSudachi(worker, (texts) => analyserRefined.notify('ja', texts));
  const besideIpadic = (parts: ReadPart<Token>[]) => readBesideOtherPack(otherReadingOf(parts, (_text, words) => [...words]), IPADIC_SPLITS);
  const kept = new KeptSplits<SudachiPiece, Token>('ja', SUDACHI_SPLITS, undefined, { version: IPADIC_SPLITS, use: besideIpadic });
  return readyForBook(analyser, worker, kept, { downloaded: SUDACHI_DOWNLOAD_SHARE, started: SUDACHI_DOWNLOAD_SHARE + START_SHARE }, onProgress, givenUp);
}
